using System.Runtime.InteropServices;

namespace PhoneBox.Agent;

/// <summary>One display as the Display modes widget shows it. <c>Hdr</c> is null when the display cannot do HDR.</summary>
public sealed record DisplayModeInfo(string Id, string Name, bool Primary, int Hz, IReadOnlyList<int> Rates, bool? Hdr);

/// <summary>
/// What the Display modes widget shows: "ok" or "unsupported" (not Windows); the displays, whether Night light is on (null
/// when its state can't be read safely), and whether the phone may change them (<c>Control</c>).
/// </summary>
public sealed record DisplayModesState(string Status, IReadOnlyList<DisplayModeInfo> Displays, bool? NightLight, bool Control);

/// <summary>
/// Windows' Night light state, kept by Windows in an undocumented CloudStore value (format as decoded by the sem-reg crate):
/// a "CB" prologue with a Unix-seconds stamp and the body's length, then a body of <c>00</c>, <c>10 00</c> when Night light
/// is on, <c>d0 0a 02</c> when the last change was made by hand, <c>c6 14</c>, the change's FILETIME and four zero bytes.
/// Numbers are unsigned LEB128. Anything that does not parse exactly is left alone: <see cref="IsOn"/> answers null and
/// <see cref="With"/> refuses, so a Windows build that stores it differently is never overwritten with a guess.
/// </summary>
internal static class NightLightBlob
{
    internal const string KeyPath = @"Software\Microsoft\Windows\CurrentVersion\CloudStore\Store\DefaultAccount\Current\default$windows.data.bluelightreduction.bluelightreductionstate\windows.data.bluelightreduction.bluelightreductionstate";
    private static readonly byte[] Prologue = [0x43, 0x42, 0x01, 0x00, 0x0a, 0x02, 0x01, 0x00, 0x2a, 0x06];
    private static readonly byte[] Magic = [0x43, 0x42, 0x01];

    internal sealed record Parsed(ulong EpochSecs, bool Active, bool Manual, ulong FileTime);

    internal static bool? IsOn(byte[]? data) => Parse(data)?.Active;

    /// <summary>The value with Night light on or off, stamped now (and later than the stored stamp, or Windows reverts it); null when <paramref name="data"/> does not parse.</summary>
    internal static byte[]? With(byte[]? data, bool on, DateTimeOffset now)
    {
        if (Parse(data) is not { } p) return null;
        var epoch = Math.Max((ulong)now.ToUnixTimeSeconds(), p.EpochSecs + 2);
        var body = new List<byte> { 0x00 };
        if (on) body.AddRange([0x10, 0x00]);
        body.AddRange([0xd0, 0x0a, 0x02]); // a change made by hand, as Windows' own switch writes it
        body.AddRange([0xc6, 0x14]);
        WriteVlq(body, (ulong)now.ToFileTime());
        body.AddRange([0x00, 0x00, 0x00, 0x00]);
        var blob = new List<byte>(Prologue);
        WriteVlq(blob, epoch);
        blob.AddRange([0x2a, 0x2b, 0x0e]);
        WriteVlq(blob, (ulong)body.Count);
        blob.AddRange(Magic);
        blob.AddRange(body);
        return [.. blob];
    }

    internal static Parsed? Parse(byte[]? d)
    {
        if (d is null || d.Length < Prologue.Length || !d.AsSpan(0, Prologue.Length).SequenceEqual(Prologue)) return null;
        var i = Prologue.Length;
        if (ReadVlq(d, ref i) is not { } epoch) return null;
        if (!Expect(d, ref i, 0x2a, 0x2b, 0x0e)) return null;
        if (ReadVlq(d, ref i) is not { } length) return null;
        if (!Expect(d, ref i, Magic)) return null;
        if ((ulong)(d.Length - i) != length) return null;
        if (!Expect(d, ref i, 0x00)) return null;
        var active = Expect(d, ref i, 0x10, 0x00);
        var manual = Expect(d, ref i, 0xd0, 0x0a, 0x02);
        if (!Expect(d, ref i, 0xc6, 0x14)) return null;
        if (ReadVlq(d, ref i) is not { } fileTime) return null;
        if (!Expect(d, ref i, 0x00, 0x00, 0x00, 0x00) || i != d.Length) return null;
        return new(epoch, active, manual, fileTime);
    }

    private static bool Expect(byte[] d, ref int i, params byte[] bytes)
    {
        if (i + bytes.Length > d.Length || !d.AsSpan(i, bytes.Length).SequenceEqual(bytes)) return false;
        i += bytes.Length;
        return true;
    }

    internal static ulong? ReadVlq(byte[] d, ref int i)
    {
        ulong value = 0;
        for (var shift = 0; shift < 64 && i < d.Length; shift += 7)
        {
            var b = d[i++];
            value |= (ulong)(b & 0x7f) << shift;
            if ((b & 0x80) == 0) return value;
        }
        return null;
    }

    internal static void WriteVlq(List<byte> into, ulong value)
    {
        do
        {
            var b = (byte)(value & 0x7f);
            value >>= 7;
            into.Add(value != 0 ? (byte)(b | 0x80) : b);
        } while (value != 0);
    }
}

/// <summary>
/// The Display modes widget: each display's refresh rate (from the modes its current resolution offers) and HDR switch,
/// and Night light. Windows only. The phone may change them only while an enabled page shows a Display modes widget with
/// "Allow changes from the phone" ticked. A rate the display does not list is refused, so the phone can only pick one
/// Windows offers itself.
/// </summary>
public sealed class DisplayModes(ConfigStore config)
{
    internal const string WidgetType = "display-modes";
    private readonly Lock _gate = new();
    private (long At, DisplayModesState State)? _cache;

    internal static bool ControlAllowed(AgentConfig c) =>
        c.Widgets(enabledPagesOnly: true).Any(w => w.Type == WidgetType && w.Bool("control") == true);

    public DisplayModesState State()
    {
        var control = ControlAllowed(config.Get());
        if (!OperatingSystem.IsWindows()) return new("unsupported", [], null, control);
        lock (_gate)
        {
            if (_cache is { } c && Environment.TickCount64 - c.At < 3000) return c.State with { Control = control };
#if WINDOWS
            var state = new DisplayModesState("ok", Native.Displays(), NightLightBlob.IsOn(Native.ReadNightLight()), control);
#else
            var state = new DisplayModesState("unsupported", [], null, control);
#endif
            _cache = (Environment.TickCount64, state);
            return state;
        }
    }

    /// <summary>A change from the phone: <paramref name="what"/> is "hz" (with <paramref name="display"/> and a rate),
    /// "hdr" (with <paramref name="display"/>, value 0/1) or "nightlight" (value 0/1). Null when done, else why not.</summary>
    public string? Set(string? what, string? display, int? value)
    {
        if (!ControlAllowed(config.Get())) return "Allow changes from the phone in the Display modes widget's settings first";
        if (!OperatingSystem.IsWindows()) return "Display modes work on Windows only";
#if WINDOWS
        lock (_gate)
        {
            _cache = null;
            var target = Native.Displays().FirstOrDefault(d => d.Id == display);
            switch (what)
            {
                case "hz":
                    if (target is null || value is not { } hz || !target.Rates.Contains(hz)) return "This refresh rate is not available";
                    return Native.SetRefresh(target.Id, hz) ? null : "Windows refused the refresh rate";
                case "hdr":
                    if (target?.Hdr is null || value is not (0 or 1)) return "This display can't use HDR";
                    return Native.SetHdr(target.Id, value == 1) ? null : "Windows refused to change HDR";
                case "nightlight":
                    if (value is not (0 or 1)) return "Unknown change";
                    var next = NightLightBlob.With(Native.ReadNightLight(), value == 1, DateTimeOffset.UtcNow);
                    if (next is null) return "Night light can't be changed on this Windows version";
                    return Native.WriteNightLight(next) ? null : "Windows refused to change Night light";
                default: return "Unknown change";
            }
        }
#else
        return "Display modes work on Windows only";
#endif
    }

    /// <summary>The refresh rates a display offers at its current size and colour depth, lowest first (0 and 1 mean "default").</summary>
    internal static IReadOnlyList<int> Rates(IEnumerable<(int W, int H, int Bits, int Hz)> modes, (int W, int H, int Bits) current) =>
        [.. modes.Where(m => m.W == current.W && m.H == current.H && m.Bits == current.Bits && m.Hz > 1).Select(m => m.Hz).Distinct().Order()];

#if WINDOWS
    private static class Native
    {
        internal static byte[]? ReadNightLight()
        {
            try
            {
                using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(NightLightBlob.KeyPath);
                return key?.GetValue("Data") as byte[];
            }
            catch (Exception ex) when (ex is System.Security.SecurityException or UnauthorizedAccessException or IOException) { return null; }
        }

        internal static bool WriteNightLight(byte[] data)
        {
            try
            {
                using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(NightLightBlob.KeyPath, writable: true);
                if (key is null) return false;
                key.SetValue("Data", data, Microsoft.Win32.RegistryValueKind.Binary);
                return true;
            }
            catch (Exception ex) when (ex is System.Security.SecurityException or UnauthorizedAccessException or IOException) { return false; }
        }

        internal static IReadOnlyList<DisplayModeInfo> Displays()
        {
            var paths = Paths();
            var list = new List<DisplayModeInfo>();
            var device = new DisplayDevice { Size = Marshal.SizeOf<DisplayDevice>() };
            for (uint i = 0; EnumDisplayDevices(null, i, ref device, 0); i++, device = new DisplayDevice { Size = Marshal.SizeOf<DisplayDevice>() })
            {
                if ((device.StateFlags & 0x1) == 0) continue; // DISPLAY_DEVICE_ATTACHED_TO_DESKTOP
                var id = device.DeviceName;
                var current = Mode(id, -1);
                if (current is null) continue;
                var modes = new List<(int, int, int, int)>();
                for (var n = 0; n < 2000 && Mode(id, n) is { } m; n++) modes.Add(((int)m.Width, (int)m.Height, (int)m.Bits, (int)m.Frequency));
                paths.TryGetValue(id, out var path);
                var name = path.Name is { Length: > 0 } friendly ? friendly : "Display " + (list.Count + 1);
                list.Add(new(id, name, (device.StateFlags & 0x4) != 0, (int)current.Value.Frequency,
                    Rates(modes, ((int)current.Value.Width, (int)current.Value.Height, (int)current.Value.Bits)), path.Found ? Hdr(path.Adapter, path.Target) : null));
            }
            return list;
        }

        internal static bool SetRefresh(string id, int hz)
        {
            if (Mode(id, -1) is not { } mode) return false;
            mode.Fields = 0x400000; // DM_DISPLAYFREQUENCY
            mode.Frequency = (uint)hz;
            return ChangeDisplaySettingsEx(id, ref mode, 0, 0x1 /* CDS_UPDATEREGISTRY */, 0) == 0;
        }

        internal static bool SetHdr(string id, bool on)
        {
            if (!Paths().TryGetValue(id, out var p) || !p.Found) return false;
            // Windows 11 24H2 and later: HDR itself (the older call there switches Auto Color Management instead)
            var hdr = new SetHdrState { Header = Header(16, Marshal.SizeOf<SetHdrState>(), p.Adapter, p.Target), Value = on ? 1u : 0u };
            if (DisplayConfigSetDeviceInfo(ref hdr) == 0) return true;
            var color = new SetAdvancedColor { Header = Header(10, Marshal.SizeOf<SetAdvancedColor>(), p.Adapter, p.Target), Value = on ? 1u : 0u };
            return DisplayConfigSetDeviceInfo(ref color) == 0;
        }

        /// <summary>Whether HDR is on, null when the display can't do HDR.</summary>
        private static bool? Hdr(Luid adapter, uint target)
        {
            var info2 = new AdvancedColorInfo2 { Header = Header(15, Marshal.SizeOf<AdvancedColorInfo2>(), adapter, target) };
            if (DisplayConfigGetDeviceInfo(ref info2) == 0)
                return (info2.Value & 0x10) == 0 ? null : (info2.Value & 0x20) != 0; // highDynamicRangeSupported, highDynamicRangeUserEnabled
            var info = new AdvancedColorInfo { Header = Header(9, Marshal.SizeOf<AdvancedColorInfo>(), adapter, target) };
            if (DisplayConfigGetDeviceInfo(ref info) != 0) return null;
            return (info.Value & 0x1) == 0 ? null : (info.Value & 0x2) != 0; // advancedColorSupported, advancedColorEnabled
        }

        /// <summary>The active display paths by GDI device name (\\.\DISPLAY1): the monitor's name and its target.</summary>
        private static Dictionary<string, (bool Found, string Name, Luid Adapter, uint Target)> Paths()
        {
            var result = new Dictionary<string, (bool, string, Luid, uint)>(StringComparer.OrdinalIgnoreCase);
            if (GetDisplayConfigBufferSizes(2 /* QDC_ONLY_ACTIVE_PATHS */, out var np, out var nm) != 0) return result;
            var paths = new PathInfo[np];
            var modes = new ModeInfo[nm];
            if (QueryDisplayConfig(2, ref np, paths, ref nm, modes, 0) != 0) return result;
            foreach (var p in paths.Take((int)np))
            {
                var source = new SourceName { Header = Header(1, Marshal.SizeOf<SourceName>(), p.SourceAdapter, p.SourceId) };
                if (DisplayConfigGetDeviceInfo(ref source) != 0 || string.IsNullOrEmpty(source.GdiName)) continue;
                var target = new TargetName { Header = Header(2, Marshal.SizeOf<TargetName>(), p.TargetAdapter, p.TargetId) };
                var name = DisplayConfigGetDeviceInfo(ref target) == 0 ? target.FriendlyName ?? "" : "";
                result.TryAdd(source.GdiName, (true, name, p.TargetAdapter, p.TargetId));
            }
            return result;
        }

        private static DeviceInfoHeader Header(uint type, int size, Luid adapter, uint id) => new() { Type = type, Size = (uint)size, Adapter = adapter, Id = id };

        private static DevMode? Mode(string id, int n)
        {
            var mode = new DevMode { Size = (ushort)Marshal.SizeOf<DevMode>(), DeviceName = "", FormName = "" };
            return EnumDisplaySettingsEx(id, n, ref mode, 0) ? mode : null;
        }

        [StructLayout(LayoutKind.Sequential)] private struct Luid { public uint Low; public int High; }
        [StructLayout(LayoutKind.Sequential)] private struct DeviceInfoHeader { public uint Type, Size; public Luid Adapter; public uint Id; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] private struct SourceName
        { public DeviceInfoHeader Header; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string GdiName; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] private struct TargetName
        {
            public DeviceInfoHeader Header; public uint Flags, OutputTechnology; public ushort EdidManufacturer, EdidProduct; public uint ConnectorInstance;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string FriendlyName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DevicePath;
        }
        [StructLayout(LayoutKind.Sequential)] private struct AdvancedColorInfo { public DeviceInfoHeader Header; public uint Value, ColorEncoding, BitsPerChannel; }
        [StructLayout(LayoutKind.Sequential)] private struct AdvancedColorInfo2 { public DeviceInfoHeader Header; public uint Value, ColorEncoding, BitsPerChannel, ActiveColorMode; }
        [StructLayout(LayoutKind.Sequential)] private struct SetAdvancedColor { public DeviceInfoHeader Header; public uint Value; }
        [StructLayout(LayoutKind.Sequential)] private struct SetHdrState { public DeviceInfoHeader Header; public uint Value; }
        [StructLayout(LayoutKind.Sequential)] private struct PathInfo
        {
            public Luid SourceAdapter; public uint SourceId, SourceModeIdx, SourceStatus;
            public Luid TargetAdapter; public uint TargetId, TargetModeIdx, OutputTechnology, Rotation, Scaling, RefreshNum, RefreshDen, ScanLine; public int TargetAvailable; public uint TargetStatus;
            public uint Flags;
        }
        [StructLayout(LayoutKind.Sequential, Size = 64)] private struct ModeInfo { public uint InfoType, Id; public Luid Adapter; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] private struct DisplayDevice
        {
            public int Size;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
            public uint StateFlags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceId;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
        }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] private struct DevMode
        {
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
            public ushort SpecVersion, DriverVersion, Size, DriverExtra; public uint Fields;
            public int X, Y; public uint Orientation, FixedOutput;
            public short Color, Duplex, YResolution, TTOption, Collate;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string FormName;
            public ushort LogPixels; public uint Bits, Width, Height, DisplayFlags, Frequency, IcmMethod, IcmIntent, Media, Dither, Reserved1, Reserved2, PanningWidth, PanningHeight;
        }

        [DllImport("user32.dll")] private static extern int GetDisplayConfigBufferSizes(uint flags, out uint paths, out uint modes);
        [DllImport("user32.dll")] private static extern int QueryDisplayConfig(uint flags, ref uint numPaths, [Out] PathInfo[] paths, ref uint numModes, [Out] ModeInfo[] modes, nint topology);
        [DllImport("user32.dll")] private static extern int DisplayConfigGetDeviceInfo(ref SourceName info);
        [DllImport("user32.dll")] private static extern int DisplayConfigGetDeviceInfo(ref TargetName info);
        [DllImport("user32.dll")] private static extern int DisplayConfigGetDeviceInfo(ref AdvancedColorInfo info);
        [DllImport("user32.dll")] private static extern int DisplayConfigGetDeviceInfo(ref AdvancedColorInfo2 info);
        [DllImport("user32.dll")] private static extern int DisplayConfigSetDeviceInfo(ref SetAdvancedColor info);
        [DllImport("user32.dll")] private static extern int DisplayConfigSetDeviceInfo(ref SetHdrState info);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool EnumDisplayDevices(string? device, uint index, ref DisplayDevice info, uint flags);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool EnumDisplaySettingsEx(string name, int mode, ref DevMode settings, uint flags);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int ChangeDisplaySettingsEx(string name, ref DevMode settings, nint window, uint flags, nint parameter);
    }
#endif
}
