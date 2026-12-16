// The Sonar Mixer's text in every language: the panel's (i18n.js PANEL, for tp()) and the settings page's (STRINGS,
// for t()), added at load only where a language has no text for it yet. A plain script loaded right after i18n.js on
// the panel and the settings page. Kept in its own file rather than in the shared locale files, so this fork's widget
// does not conflict with upstream's translation updates. "SteelSeries GG", "Sonar" and "ChatMix" are names.
(() => {
const KEYS = [
  'Sonar offline', 'Connecting to Sonar…',
  'Turn on SteelSeries Sonar in desktop settings (Control Deck › Optional audio integrations)',
  'Update the PhoneBox agent to use the Sonar Mixer', 'Read only: allow changes in the widget settings',
  'ChatMix is unavailable in Sonar right now', 'Classic', 'Streamer', 'Streaming', 'Monitoring',
  'Master', 'Game', 'Chat', 'Media', 'Aux', 'Mic',
  // the agent's reasons for "Sonar offline" (SonarMixer.DiscoverAsync)
  'SteelSeries GG is not installed', 'SteelSeries GG is not running', 'This SteelSeries GG has no Sonar',
  'Sonar is turned off in SteelSeries GG', 'Sonar is starting', 'Sonar is not answering',
];
const T = {
  de: ['Sonar offline', 'Verbinde mit Sonar…', 'Schalte SteelSeries Sonar in den Desktop-Einstellungen ein (Control Deck › Optionale Audio-Integrationen)', 'Aktualisiere den PhoneBox-Agent, um den Sonar Mixer zu nutzen', 'Nur lesen: Änderungen in den Widget-Einstellungen erlauben', 'ChatMix ist in Sonar gerade nicht verfügbar', 'Klassisch', 'Streamer', 'Streaming', 'Monitoring', 'Master', 'Spiel', 'Chat', 'Medien', 'Aux', 'Mikro', 'SteelSeries GG ist nicht installiert', 'SteelSeries GG läuft nicht', 'Dieses SteelSeries GG hat kein Sonar', 'Sonar ist in SteelSeries GG ausgeschaltet', 'Sonar startet', 'Sonar antwortet nicht'],
  fr: ['Sonar hors ligne', 'Connexion à Sonar…', 'Activez SteelSeries Sonar dans les paramètres du bureau (Control Deck › Intégrations audio facultatives)', 'Mettez à jour l’agent PhoneBox pour utiliser le Sonar Mixer', 'Lecture seule : autorisez les modifications dans les paramètres du widget', 'ChatMix est indisponible dans Sonar pour le moment', 'Classique', 'Streamer', 'Diffusion', 'Retour', 'Général', 'Jeu', 'Chat', 'Médias', 'Aux', 'Micro', 'SteelSeries GG n’est pas installé', 'SteelSeries GG n’est pas lancé', 'Ce SteelSeries GG n’a pas Sonar', 'Sonar est désactivé dans SteelSeries GG', 'Sonar démarre', 'Sonar ne répond pas'],
  es: ['Sonar sin conexión', 'Conectando con Sonar…', 'Activa SteelSeries Sonar en los ajustes del escritorio (Control Deck › Integraciones de audio opcionales)', 'Actualiza el agente de PhoneBox para usar el Sonar Mixer', 'Solo lectura: permite los cambios en los ajustes del widget', 'ChatMix no está disponible en Sonar ahora mismo', 'Clásico', 'Streamer', 'Transmisión', 'Monitorización', 'General', 'Juego', 'Chat', 'Multimedia', 'Aux', 'Micro', 'SteelSeries GG no está instalado', 'SteelSeries GG no se está ejecutando', 'Este SteelSeries GG no tiene Sonar', 'Sonar está desactivado en SteelSeries GG', 'Sonar se está iniciando', 'Sonar no responde'],
  it: ['Sonar offline', 'Connessione a Sonar…', 'Attiva SteelSeries Sonar nelle impostazioni desktop (Control Deck › Integrazioni audio opzionali)', 'Aggiorna l’agente PhoneBox per usare il Sonar Mixer', 'Sola lettura: consenti le modifiche nelle impostazioni del widget', 'ChatMix non è disponibile in Sonar al momento', 'Classica', 'Streamer', 'Streaming', 'Monitoraggio', 'Master', 'Gioco', 'Chat', 'Media', 'Aux', 'Micro', 'SteelSeries GG non è installato', 'SteelSeries GG non è in esecuzione', 'Questo SteelSeries GG non ha Sonar', 'Sonar è disattivato in SteelSeries GG', 'Sonar si sta avviando', 'Sonar non risponde'],
  pt: ['Sonar offline', 'A ligar ao Sonar…', 'Ative o SteelSeries Sonar nas definições do computador (Control Deck › Integrações de áudio opcionais)', 'Atualize o agente PhoneBox para usar o Sonar Mixer', 'Só leitura: permita alterações nas definições do widget', 'O ChatMix não está disponível no Sonar neste momento', 'Clássico', 'Streamer', 'Transmissão', 'Monitorização', 'Geral', 'Jogo', 'Chat', 'Multimédia', 'Aux', 'Micro', 'O SteelSeries GG não está instalado', 'O SteelSeries GG não está em execução', 'Este SteelSeries GG não tem Sonar', 'O Sonar está desativado no SteelSeries GG', 'O Sonar está a iniciar', 'O Sonar não responde'],
  'pt-BR': ['Sonar offline', 'Conectando ao Sonar…', 'Ative o SteelSeries Sonar nas configurações do computador (Control Deck › Integrações de áudio opcionais)', 'Atualize o agente do PhoneBox para usar o Sonar Mixer', 'Somente leitura: permita alterações nas configurações do widget', 'O ChatMix não está disponível no Sonar agora', 'Clássico', 'Streamer', 'Transmissão', 'Monitoramento', 'Geral', 'Jogo', 'Chat', 'Mídia', 'Aux', 'Micro', 'O SteelSeries GG não está instalado', 'O SteelSeries GG não está em execução', 'Este SteelSeries GG não tem Sonar', 'O Sonar está desativado no SteelSeries GG', 'O Sonar está iniciando', 'O Sonar não responde'],
  ro: ['Sonar offline', 'Se conectează la Sonar…', 'Activează SteelSeries Sonar în setările de pe computer (Control Deck › Integrări audio opționale)', 'Actualizează agentul PhoneBox pentru a folosi Sonar Mixer', 'Doar citire: permite modificări în setările widgetului', 'ChatMix nu este disponibil în Sonar acum', 'Clasic', 'Streamer', 'Streaming', 'Monitorizare', 'Master', 'Joc', 'Chat', 'Media', 'Aux', 'Microfon', 'SteelSeries GG nu este instalat', 'SteelSeries GG nu rulează', 'Acest SteelSeries GG nu are Sonar', 'Sonar este dezactivat în SteelSeries GG', 'Sonar pornește', 'Sonar nu răspunde'],
  vi: ['Sonar ngoại tuyến', 'Đang kết nối với Sonar…', 'Bật SteelSeries Sonar trong cài đặt trên máy tính (Control Deck › Tích hợp âm thanh tùy chọn)', 'Hãy cập nhật PhoneBox agent để dùng Sonar Mixer', 'Chỉ đọc: cho phép thay đổi trong cài đặt widget', 'ChatMix hiện không khả dụng trong Sonar', 'Cổ điển', 'Streamer', 'Phát trực tiếp', 'Giám sát', 'Tổng', 'Trò chơi', 'Trò chuyện', 'Đa phương tiện', 'Aux', 'Micro', 'SteelSeries GG chưa được cài đặt', 'SteelSeries GG không chạy', 'SteelSeries GG này không có Sonar', 'Sonar đang tắt trong SteelSeries GG', 'Sonar đang khởi động', 'Sonar không phản hồi'],
  tr: ['Sonar çevrimdışı', 'Sonar’a bağlanılıyor…', 'Masaüstü ayarlarında SteelSeries Sonar’ı açın (Control Deck › İsteğe bağlı ses entegrasyonları)', 'Sonar Mixer’ı kullanmak için PhoneBox ajanını güncelleyin', 'Salt okunur: değişikliklere widget ayarlarından izin verin', 'ChatMix şu anda Sonar’da kullanılamıyor', 'Klasik', 'Yayıncı', 'Yayın', 'İzleme', 'Ana', 'Oyun', 'Sohbet', 'Medya', 'Aux', 'Mikrofon', 'SteelSeries GG yüklü değil', 'SteelSeries GG çalışmıyor', 'Bu SteelSeries GG’de Sonar yok', 'Sonar, SteelSeries GG’de kapalı', 'Sonar başlatılıyor', 'Sonar yanıt vermiyor'],
  nl: ['Sonar offline', 'Verbinden met Sonar…', 'Zet SteelSeries Sonar aan in de instellingen op de computer (Control Deck › Optionele audio-integraties)', 'Werk de PhoneBox-agent bij om de Sonar Mixer te gebruiken', 'Alleen lezen: sta wijzigingen toe in de widgetinstellingen', 'ChatMix is nu niet beschikbaar in Sonar', 'Klassiek', 'Streamer', 'Streaming', 'Monitoring', 'Master', 'Game', 'Chat', 'Media', 'Aux', 'Microfoon', 'SteelSeries GG is niet geïnstalleerd', 'SteelSeries GG draait niet', 'Deze SteelSeries GG heeft geen Sonar', 'Sonar staat uit in SteelSeries GG', 'Sonar wordt gestart', 'Sonar reageert niet'],
  pl: ['Sonar offline', 'Łączenie z Sonar…', 'Włącz SteelSeries Sonar w ustawieniach na komputerze (Control Deck › Opcjonalne integracje audio)', 'Zaktualizuj agenta PhoneBox, aby używać Sonar Mixer', 'Tylko odczyt: zezwól na zmiany w ustawieniach widżetu', 'ChatMix jest teraz niedostępny w Sonar', 'Klasyczny', 'Streamer', 'Transmisja', 'Odsłuch', 'Główny', 'Gra', 'Czat', 'Multimedia', 'Aux', 'Mikrofon', 'SteelSeries GG nie jest zainstalowany', 'SteelSeries GG nie działa', 'Ten SteelSeries GG nie ma Sonar', 'Sonar jest wyłączony w SteelSeries GG', 'Sonar się uruchamia', 'Sonar nie odpowiada'],
  ru: ['Sonar не в сети', 'Подключение к Sonar…', 'Включите SteelSeries Sonar в настройках на компьютере (Control Deck › Дополнительные аудиоинтеграции)', 'Обновите агент PhoneBox, чтобы использовать Sonar Mixer', 'Только чтение: разрешите изменения в настройках виджета', 'ChatMix сейчас недоступен в Sonar', 'Классический', 'Стример', 'Трансляция', 'Мониторинг', 'Общий', 'Игра', 'Чат', 'Медиа', 'Aux', 'Микрофон', 'SteelSeries GG не установлен', 'SteelSeries GG не запущен', 'В этом SteelSeries GG нет Sonar', 'Sonar выключен в SteelSeries GG', 'Sonar запускается', 'Sonar не отвечает'],
  uk: ['Sonar не в мережі', 'Підключення до Sonar…', 'Увімкніть SteelSeries Sonar у налаштуваннях на комп’ютері (Control Deck › Додаткові аудіоінтеграції)', 'Оновіть агент PhoneBox, щоб використовувати Sonar Mixer', 'Лише читання: дозвольте зміни в налаштуваннях віджета', 'ChatMix зараз недоступний у Sonar', 'Класичний', 'Стример', 'Трансляція', 'Моніторинг', 'Загальний', 'Гра', 'Чат', 'Медіа', 'Aux', 'Мікрофон', 'SteelSeries GG не встановлено', 'SteelSeries GG не запущено', 'У цьому SteelSeries GG немає Sonar', 'Sonar вимкнено в SteelSeries GG', 'Sonar запускається', 'Sonar не відповідає'],
  el: ['Το Sonar είναι εκτός σύνδεσης', 'Σύνδεση με το Sonar…', 'Ενεργοποιήστε το SteelSeries Sonar στις ρυθμίσεις του υπολογιστή (Control Deck › Προαιρετικές ενσωματώσεις ήχου)', 'Ενημερώστε τον agent του PhoneBox για να χρησιμοποιήσετε το Sonar Mixer', 'Μόνο ανάγνωση: επιτρέψτε αλλαγές στις ρυθμίσεις του widget', 'Το ChatMix δεν είναι διαθέσιμο στο Sonar αυτή τη στιγμή', 'Κλασική', 'Streamer', 'Μετάδοση', 'Παρακολούθηση', 'Κύρια', 'Παιχνίδι', 'Συνομιλία', 'Πολυμέσα', 'Aux', 'Μικρόφωνο', 'Το SteelSeries GG δεν είναι εγκατεστημένο', 'Το SteelSeries GG δεν εκτελείται', 'Αυτό το SteelSeries GG δεν έχει Sonar', 'Το Sonar είναι απενεργοποιημένο στο SteelSeries GG', 'Το Sonar ξεκινά', 'Το Sonar δεν αποκρίνεται'],
  cs: ['Sonar je offline', 'Připojování k Sonar…', 'Zapněte SteelSeries Sonar v nastavení na počítači (Control Deck › Volitelné zvukové integrace)', 'Aktualizujte agenta PhoneBox, abyste mohli používat Sonar Mixer', 'Jen pro čtení: povolte změny v nastavení widgetu', 'ChatMix teď není v Sonar dostupný', 'Klasický', 'Streamer', 'Stream', 'Odposlech', 'Hlavní', 'Hra', 'Chat', 'Média', 'Aux', 'Mikrofon', 'SteelSeries GG není nainstalováno', 'SteelSeries GG neběží', 'Toto SteelSeries GG nemá Sonar', 'Sonar je v SteelSeries GG vypnutý', 'Sonar se spouští', 'Sonar neodpovídá'],
  id: ['Sonar offline', 'Menghubungkan ke Sonar…', 'Aktifkan SteelSeries Sonar di pengaturan komputer (Control Deck › Integrasi audio opsional)', 'Perbarui agen PhoneBox untuk memakai Sonar Mixer', 'Hanya baca: izinkan perubahan di pengaturan widget', 'ChatMix sedang tidak tersedia di Sonar', 'Klasik', 'Streamer', 'Streaming', 'Pemantauan', 'Master', 'Game', 'Obrolan', 'Media', 'Aux', 'Mik', 'SteelSeries GG tidak terpasang', 'SteelSeries GG tidak berjalan', 'SteelSeries GG ini tidak punya Sonar', 'Sonar dimatikan di SteelSeries GG', 'Sonar sedang dimulai', 'Sonar tidak merespons'],
  th: ['Sonar ออฟไลน์', 'กำลังเชื่อมต่อกับ Sonar…', 'เปิด SteelSeries Sonar ในการตั้งค่าบนคอมพิวเตอร์ (Control Deck › การเชื่อมต่อเสียงเพิ่มเติม)', 'อัปเดตเอเจนต์ PhoneBox เพื่อใช้ Sonar Mixer', 'อ่านอย่างเดียว: อนุญาตการเปลี่ยนแปลงในการตั้งค่าวิดเจ็ต', 'ขณะนี้ ChatMix ใช้ไม่ได้ใน Sonar', 'คลาสสิก', 'สตรีมเมอร์', 'สตรีม', 'มอนิเตอร์', 'หลัก', 'เกม', 'แชท', 'สื่อ', 'Aux', 'ไมค์', 'ไม่ได้ติดตั้ง SteelSeries GG', 'SteelSeries GG ไม่ได้ทำงาน', 'SteelSeries GG นี้ไม่มี Sonar', 'Sonar ถูกปิดใน SteelSeries GG', 'Sonar กำลังเริ่มทำงาน', 'Sonar ไม่ตอบสนอง'],
  hi: ['Sonar ऑफ़लाइन है', 'Sonar से कनेक्ट हो रहा है…', 'कंप्यूटर की सेटिंग में SteelSeries Sonar चालू करें (Control Deck › वैकल्पिक ऑडियो इंटीग्रेशन)', 'Sonar Mixer इस्तेमाल करने के लिए PhoneBox एजेंट अपडेट करें', 'केवल पढ़ने के लिए: विजेट की सेटिंग में बदलाव की अनुमति दें', 'ChatMix अभी Sonar में उपलब्ध नहीं है', 'क्लासिक', 'स्ट्रीमर', 'स्ट्रीमिंग', 'मॉनिटरिंग', 'मास्टर', 'गेम', 'चैट', 'मीडिया', 'Aux', 'माइक', 'SteelSeries GG इंस्टॉल नहीं है', 'SteelSeries GG नहीं चल रहा है', 'इस SteelSeries GG में Sonar नहीं है', 'SteelSeries GG में Sonar बंद है', 'Sonar शुरू हो रहा है', 'Sonar जवाब नहीं दे रहा है'],
  ar: ['Sonar غير متصل', 'جارٍ الاتصال بـ Sonar…', 'فعّل SteelSeries Sonar في إعدادات الكمبيوتر (Control Deck › تكاملات الصوت الاختيارية)', 'حدّث وكيل PhoneBox لاستخدام Sonar Mixer', 'للقراءة فقط: اسمح بالتغييرات في إعدادات الأداة', 'ChatMix غير متاح في Sonar الآن', 'كلاسيكي', 'البث المباشر', 'البث', 'المراقبة', 'الرئيسي', 'اللعبة', 'الدردشة', 'الوسائط', 'Aux', 'الميكروفون', 'SteelSeries GG غير مثبّت', 'SteelSeries GG لا يعمل', 'لا يحتوي SteelSeries GG هذا على Sonar', 'Sonar متوقف في SteelSeries GG', 'جارٍ تشغيل Sonar', 'Sonar لا يستجيب'],
  zh: ['Sonar 离线', '正在连接 Sonar…', '请在电脑设置中开启 SteelSeries Sonar（Control Deck › 可选音频集成）', '请更新 PhoneBox 代理以使用 Sonar Mixer', '只读：请在小组件设置中允许更改', 'Sonar 中暂时无法使用 ChatMix', '经典', '主播', '直播', '监听', '主音量', '游戏', '聊天', '媒体', 'Aux', '麦克风', '未安装 SteelSeries GG', 'SteelSeries GG 未运行', '此 SteelSeries GG 没有 Sonar', 'SteelSeries GG 中的 Sonar 已关闭', 'Sonar 正在启动', 'Sonar 没有响应'],
  'zh-Hant': ['Sonar 離線', '正在連線至 Sonar…', '請在電腦設定中開啟 SteelSeries Sonar（Control Deck › 選用音訊整合）', '請更新 PhoneBox 代理程式以使用 Sonar Mixer', '唯讀：請在小工具設定中允許變更', 'Sonar 目前無法使用 ChatMix', '經典', '實況主', '直播', '監聽', '主音量', '遊戲', '聊天', '媒體', 'Aux', '麥克風', '未安裝 SteelSeries GG', 'SteelSeries GG 未執行', '此 SteelSeries GG 沒有 Sonar', 'SteelSeries GG 中的 Sonar 已關閉', 'Sonar 正在啟動', 'Sonar 沒有回應'],
  ja: ['Sonar はオフラインです', 'Sonar に接続しています…', 'PC の設定で SteelSeries Sonar をオンにしてください（Control Deck › オプションのオーディオ連携）', 'Sonar Mixer を使うには PhoneBox エージェントを更新してください', '読み取り専用：ウィジェットの設定で変更を許可してください', '現在 Sonar で ChatMix は使用できません', 'クラシック', 'ストリーマー', '配信', 'モニタリング', 'マスター', 'ゲーム', 'チャット', 'メディア', 'Aux', 'マイク', 'SteelSeries GG がインストールされていません', 'SteelSeries GG が起動していません', 'この SteelSeries GG には Sonar がありません', 'SteelSeries GG で Sonar がオフになっています', 'Sonar を起動しています', 'Sonar が応答しません'],
  ko: ['Sonar 오프라인', 'Sonar에 연결하는 중…', '컴퓨터 설정에서 SteelSeries Sonar를 켜세요 (Control Deck › 선택 오디오 연동)', 'Sonar Mixer를 사용하려면 PhoneBox 에이전트를 업데이트하세요', '읽기 전용: 위젯 설정에서 변경을 허용하세요', '지금은 Sonar에서 ChatMix를 사용할 수 없습니다', '클래식', '스트리머', '스트리밍', '모니터링', '마스터', '게임', '채팅', '미디어', 'Aux', '마이크', 'SteelSeries GG가 설치되어 있지 않습니다', 'SteelSeries GG가 실행 중이 아닙니다', '이 SteelSeries GG에는 Sonar가 없습니다', 'SteelSeries GG에서 Sonar가 꺼져 있습니다', 'Sonar를 시작하는 중', 'Sonar가 응답하지 않습니다'],
  fa: ['Sonar آفلاین است', 'در حال اتصال به Sonar…', 'SteelSeries Sonar را در تنظیمات رایانه روشن کنید (Control Deck › یکپارچه‌سازی‌های صوتی اختیاری)', 'برای استفاده از Sonar Mixer، عامل PhoneBox را به‌روز کنید', 'فقط خواندنی: در تنظیمات ابزارک اجازه تغییر بدهید', 'ChatMix اکنون در Sonar در دسترس نیست', 'کلاسیک', 'استریمر', 'پخش', 'مانیتورینگ', 'اصلی', 'بازی', 'گفتگو', 'رسانه', 'Aux', 'میکروفون', 'SteelSeries GG نصب نیست', 'SteelSeries GG اجرا نمی‌شود', 'این SteelSeries GG دارای Sonar نیست', 'Sonar در SteelSeries GG خاموش است', 'Sonar در حال راه‌اندازی است', 'Sonar پاسخ نمی‌دهد'],
};

const SETTINGS = {
 "en": [
  "SteelSeries Sonar (for the Sonar Mixer widget)",
  "Reads and sets Sonar on this computer through its local API while a Sonar Mixer widget is on a page. Changing it from the phone also needs the widget's own option."
 ],
 "de": [
  "SteelSeries Sonar (für das Sonar-Mixer-Widget)",
  "Liest und setzt Sonar auf diesem Computer über seine lokale API, solange ein Sonar-Mixer-Widget auf einer Seite ist. Änderungen vom Telefon brauchen zusätzlich die Option des Widgets."
 ],
 "fr": [
  "SteelSeries Sonar (pour le widget Sonar Mixer)",
  "Lit et règle Sonar sur cet ordinateur via son API locale tant qu’un widget Sonar Mixer est sur une page. Le modifier depuis le téléphone demande aussi l’option du widget."
 ],
 "es": [
  "SteelSeries Sonar (para el widget Sonar Mixer)",
  "Lee y ajusta Sonar en este ordenador mediante su API local mientras haya un widget Sonar Mixer en una página. Cambiarlo desde el teléfono también requiere la opción del propio widget."
 ],
 "it": [
  "SteelSeries Sonar (per il widget Sonar Mixer)",
  "Legge e imposta Sonar su questo computer tramite la sua API locale finché un widget Sonar Mixer è su una pagina. Per modificarlo dal telefono serve anche l’opzione del widget."
 ],
 "pt": [
  "SteelSeries Sonar (para o widget Sonar Mixer)",
  "Lê e ajusta o Sonar neste computador através da sua API local enquanto houver um widget Sonar Mixer numa página. Alterá-lo a partir do telemóvel também requer a opção do widget."
 ],
 "pt-BR": [
  "SteelSeries Sonar (para o widget Sonar Mixer)",
  "Lê e ajusta o Sonar neste computador pela API local dele enquanto houver um widget Sonar Mixer em uma página. Alterar pelo celular também exige a opção do próprio widget."
 ],
 "ro": [
  "SteelSeries Sonar (pentru widgetul Sonar Mixer)",
  "Citește și setează Sonar pe acest computer prin API-ul său local cât timp un widget Sonar Mixer este pe o pagină. Modificarea de pe telefon necesită și opțiunea widgetului."
 ],
 "vi": [
  "SteelSeries Sonar (dành cho tiện ích Sonar Mixer)",
  "Đọc và chỉnh Sonar trên máy tính này qua API cục bộ của nó khi có widget Sonar Mixer trên một trang. Thay đổi từ điện thoại còn cần tùy chọn riêng của widget."
 ],
 "tr": [
  "SteelSeries Sonar (Sonar Mixer widget’ı için)",
  "Bir sayfada Sonar Mixer widget’ı varken bu bilgisayardaki Sonar’ı yerel API’si üzerinden okur ve ayarlar. Telefondan değiştirmek için widget’ın kendi seçeneği de gerekir."
 ],
 "nl": [
  "SteelSeries Sonar (voor de Sonar Mixer-widget)",
  "Leest en stelt Sonar op deze computer in via de lokale API zolang er een Sonar Mixer-widget op een pagina staat. Wijzigen vanaf de telefoon vraagt ook de eigen optie van de widget."
 ],
 "pl": [
  "SteelSeries Sonar (dla widżetu Sonar Mixer)",
  "Odczytuje i ustawia Sonar na tym komputerze przez jego lokalne API, gdy widżet Sonar Mixer jest na stronie. Zmiany z telefonu wymagają też opcji samego widżetu."
 ],
 "ru": [
  "SteelSeries Sonar (для виджета Sonar Mixer)",
  "Читает и настраивает Sonar на этом компьютере через его локальный API, пока виджет Sonar Mixer есть на странице. Для изменений с телефона нужна ещё опция самого виджета."
 ],
 "uk": [
  "SteelSeries Sonar (для віджета Sonar Mixer)",
  "Читає й налаштовує Sonar на цьому комп’ютері через його локальний API, поки віджет Sonar Mixer є на сторінці. Для змін із телефона потрібна ще опція самого віджета."
 ],
 "el": [
  "SteelSeries Sonar (για το widget Sonar Mixer)",
  "Διαβάζει και ρυθμίζει το Sonar σε αυτόν τον υπολογιστή μέσω του τοπικού API του, όσο υπάρχει widget Sonar Mixer σε μια σελίδα. Για αλλαγές από το τηλέφωνο χρειάζεται και η επιλογή του ίδιου του widget."
 ],
 "cs": [
  "SteelSeries Sonar (pro widget Sonar Mixer)",
  "Čte a nastavuje Sonar na tomto počítači přes jeho místní API, dokud je widget Sonar Mixer na stránce. Změny z telefonu vyžadují také vlastní volbu widgetu."
 ],
 "id": [
  "SteelSeries Sonar (untuk widget Sonar Mixer)",
  "Membaca dan mengatur Sonar di komputer ini melalui API lokalnya selama widget Sonar Mixer ada di sebuah halaman. Mengubahnya dari ponsel juga memerlukan opsi widget itu sendiri."
 ],
 "th": [
  "SteelSeries Sonar (สำหรับวิดเจ็ต Sonar Mixer)",
  "อ่านและตั้งค่า Sonar บนคอมพิวเตอร์เครื่องนี้ผ่าน API ภายในเครื่องขณะที่มีวิดเจ็ต Sonar Mixer อยู่บนหน้า การเปลี่ยนจากโทรศัพท์ต้องเปิดตัวเลือกของวิดเจ็ตด้วย"
 ],
 "hi": [
  "SteelSeries Sonar (Sonar Mixer विजेट के लिए)",
  "जब किसी पेज पर Sonar Mixer विजेट हो, तब इस कंप्यूटर पर Sonar को उसके लोकल API से पढ़ता और सेट करता है। फ़ोन से बदलने के लिए विजेट का अपना विकल्प भी चाहिए।"
 ],
 "ar": [
  "SteelSeries Sonar (لأداة Sonar Mixer)",
  "يقرأ Sonar على هذا الكمبيوتر ويضبطه عبر واجهته البرمجية المحلية ما دامت أداة Sonar Mixer على إحدى الصفحات. يتطلب التغيير من الهاتف أيضًا خيار الأداة نفسها."
 ],
 "zh": [
  "SteelSeries Sonar（用于 Sonar Mixer 小组件）",
  "当页面上有 Sonar Mixer 小组件时，通过本机 API 读取和设置这台电脑上的 Sonar。从手机更改还需要开启该小组件自己的选项。"
 ],
 "zh-Hant": [
  "SteelSeries Sonar（用於 Sonar Mixer 小工具）",
  "當頁面上有 Sonar Mixer 小工具時，透過本機 API 讀取並設定這台電腦上的 Sonar。從手機變更還需要開啟該小工具本身的選項。"
 ],
 "ja": [
  "SteelSeries Sonar（Sonar Mixer ウィジェット用）",
  "Sonar Mixer ウィジェットがページにある間、このコンピューターの Sonar をローカル API で読み取り、設定します。電話から変更するにはウィジェット自体のオプションも必要です。"
 ],
 "ko": [
  "SteelSeries Sonar (Sonar Mixer 위젯용)",
  "Sonar Mixer 위젯이 페이지에 있는 동안 이 컴퓨터의 Sonar를 로컬 API로 읽고 설정합니다. 휴대폰에서 바꾸려면 위젯 자체 옵션도 필요합니다."
 ],
 "fa": [
  "SteelSeries Sonar (برای ابزارک Sonar Mixer)",
  "تا وقتی ابزارک Sonar Mixer روی یک صفحه است، Sonar را روی این رایانه از راه API محلی آن می‌خواند و تنظیم می‌کند. تغییر آن از گوشی به گزینه خود ابزارک هم نیاز دارد."
 ]
};

const CATALOG_KEYS = ["Sonar Mixer", "SteelSeries Sonar channels and ChatMix (Windows, needs Sonar turned on in Control Deck settings).", "Allow changing Sonar from the phone", "Mix to show in Streamer mode", "Monitoring (what you hear)", "Streaming (what the stream hears)", "Show the ChatMix slider"];
const CATALOG = {
 "de": [
  "Sonar-Mixer",
  "SteelSeries-Sonar-Kanäle und ChatMix (Windows, Sonar muss in den Control-Deck-Einstellungen eingeschaltet sein).",
  "Änderungen an Sonar vom Telefon erlauben",
  "Im Streamer-Modus gezeigter Mix",
  "Monitoring (was du hörst)",
  "Streaming (was der Stream hört)",
  "ChatMix-Regler zeigen"
 ],
 "fr": [
  "Mixeur Sonar",
  "Canaux SteelSeries Sonar et ChatMix (Windows, Sonar doit être activé dans les paramètres Control Deck).",
  "Autoriser les modifications de Sonar depuis le téléphone",
  "Mix affiché en mode Streamer",
  "Retour (ce que vous entendez)",
  "Diffusion (ce que le stream entend)",
  "Afficher le curseur ChatMix"
 ],
 "es": [
  "Mezclador Sonar",
  "Canales de SteelSeries Sonar y ChatMix (Windows, requiere Sonar activado en los ajustes de Control Deck).",
  "Permitir cambiar Sonar desde el teléfono",
  "Mezcla que se muestra en modo Streamer",
  "Monitorización (lo que oyes)",
  "Transmisión (lo que oye el stream)",
  "Mostrar el control ChatMix"
 ],
 "it": [
  "Mixer Sonar",
  "Canali di SteelSeries Sonar e ChatMix (Windows, richiede Sonar attivo nelle impostazioni di Control Deck).",
  "Consenti di modificare Sonar dal telefono",
  "Mix da mostrare in modalità Streamer",
  "Monitoraggio (ciò che senti)",
  "Streaming (ciò che sente lo stream)",
  "Mostra il cursore ChatMix"
 ],
 "pt": [
  "Misturador Sonar",
  "Canais do SteelSeries Sonar e ChatMix (Windows, requer o Sonar ativado nas definições do Control Deck).",
  "Permitir alterar o Sonar a partir do telemóvel",
  "Mistura a mostrar no modo Streamer",
  "Monitorização (o que ouve)",
  "Transmissão (o que a transmissão ouve)",
  "Mostrar o controlo ChatMix"
 ],
 "pt-BR": [
  "Mixer do Sonar",
  "Canais do SteelSeries Sonar e ChatMix (Windows, exige o Sonar ativado nas configurações do Control Deck).",
  "Permitir alterar o Sonar pelo celular",
  "Mix exibido no modo Streamer",
  "Monitoramento (o que você ouve)",
  "Transmissão (o que a live ouve)",
  "Mostrar o controle ChatMix"
 ],
 "ro": [
  "Mixer Sonar",
  "Canalele SteelSeries Sonar și ChatMix (Windows, necesită Sonar activat în setările Control Deck).",
  "Permite modificarea Sonar de pe telefon",
  "Mixul afișat în modul Streamer",
  "Monitorizare (ce auzi tu)",
  "Streaming (ce aude streamul)",
  "Arată glisorul ChatMix"
 ],
 "vi": [
  "Bộ trộn Sonar",
  "Các kênh SteelSeries Sonar và ChatMix (Windows, cần bật Sonar trong cài đặt Control Deck).",
  "Cho phép thay đổi Sonar từ điện thoại",
  "Bản trộn hiển thị ở chế độ Streamer",
  "Giám sát (những gì bạn nghe)",
  "Phát trực tiếp (những gì luồng phát nghe)",
  "Hiện thanh trượt ChatMix"
 ],
 "tr": [
  "Sonar Mikseri",
  "SteelSeries Sonar kanalları ve ChatMix (Windows, Control Deck ayarlarında Sonar’ın açık olması gerekir).",
  "Sonar’ın telefondan değiştirilmesine izin ver",
  "Yayıncı modunda gösterilecek miks",
  "İzleme (sizin duyduğunuz)",
  "Yayın (yayının duyduğu)",
  "ChatMix kaydırıcısını göster"
 ],
 "nl": [
  "Sonar-mixer",
  "SteelSeries Sonar-kanalen en ChatMix (Windows, Sonar moet aan staan in de Control Deck-instellingen).",
  "Wijzigen van Sonar vanaf de telefoon toestaan",
  "Mix die in Streamer-modus wordt getoond",
  "Monitoring (wat jij hoort)",
  "Streaming (wat de stream hoort)",
  "ChatMix-schuif tonen"
 ],
 "pl": [
  "Mikser Sonar",
  "Kanały SteelSeries Sonar i ChatMix (Windows, wymaga włączenia Sonar w ustawieniach Control Deck).",
  "Zezwól na zmianę Sonar z telefonu",
  "Miks pokazywany w trybie Streamer",
  "Odsłuch (to, co słyszysz)",
  "Transmisja (to, co słyszy stream)",
  "Pokaż suwak ChatMix"
 ],
 "ru": [
  "Микшер Sonar",
  "Каналы SteelSeries Sonar и ChatMix (Windows, Sonar должен быть включён в настройках Control Deck).",
  "Разрешить менять Sonar с телефона",
  "Микс в режиме стримера",
  "Мониторинг (что слышите вы)",
  "Трансляция (что слышит стрим)",
  "Показывать ползунок ChatMix"
 ],
 "uk": [
  "Мікшер Sonar",
  "Канали SteelSeries Sonar і ChatMix (Windows, Sonar має бути увімкнено в налаштуваннях Control Deck).",
  "Дозволити змінювати Sonar із телефона",
  "Мікс у режимі стримера",
  "Моніторинг (що чуєте ви)",
  "Трансляція (що чує стрим)",
  "Показувати повзунок ChatMix"
 ],
 "el": [
  "Μίκτης Sonar",
  "Κανάλια SteelSeries Sonar και ChatMix (Windows, απαιτεί ενεργό Sonar στις ρυθμίσεις του Control Deck).",
  "Να επιτρέπονται αλλαγές στο Sonar από το τηλέφωνο",
  "Μίξη που εμφανίζεται σε λειτουργία Streamer",
  "Παρακολούθηση (ό,τι ακούτε)",
  "Μετάδοση (ό,τι ακούει το stream)",
  "Εμφάνιση του ρυθμιστικού ChatMix"
 ],
 "cs": [
  "Mixér Sonar",
  "Kanály SteelSeries Sonar a ChatMix (Windows, vyžaduje zapnutý Sonar v nastavení Control Deck).",
  "Povolit změny Sonar z telefonu",
  "Mix zobrazený v režimu Streamer",
  "Odposlech (co slyšíte vy)",
  "Stream (co slyší stream)",
  "Zobrazit posuvník ChatMix"
 ],
 "id": [
  "Mixer Sonar",
  "Kanal SteelSeries Sonar dan ChatMix (Windows, Sonar harus diaktifkan di pengaturan Control Deck).",
  "Izinkan mengubah Sonar dari ponsel",
  "Mix yang ditampilkan di mode Streamer",
  "Pemantauan (yang Anda dengar)",
  "Streaming (yang didengar stream)",
  "Tampilkan penggeser ChatMix"
 ],
 "th": [
  "มิกเซอร์ Sonar",
  "ช่องเสียง SteelSeries Sonar และ ChatMix (Windows ต้องเปิด Sonar ในการตั้งค่า Control Deck)",
  "อนุญาตให้เปลี่ยน Sonar จากโทรศัพท์",
  "มิกซ์ที่แสดงในโหมดสตรีมเมอร์",
  "มอนิเตอร์ (สิ่งที่คุณได้ยิน)",
  "สตรีม (สิ่งที่สตรีมได้ยิน)",
  "แสดงแถบเลื่อน ChatMix"
 ],
 "hi": [
  "Sonar मिक्सर",
  "SteelSeries Sonar चैनल और ChatMix (Windows, Control Deck सेटिंग में Sonar चालू होना चाहिए)।",
  "फ़ोन से Sonar बदलने की अनुमति दें",
  "स्ट्रीमर मोड में दिखने वाला मिक्स",
  "मॉनिटरिंग (जो आप सुनते हैं)",
  "स्ट्रीमिंग (जो स्ट्रीम सुनता है)",
  "ChatMix स्लाइडर दिखाएँ"
 ],
 "ar": [
  "مازج Sonar",
  "قنوات SteelSeries Sonar وChatMix (Windows، يتطلب تفعيل Sonar في إعدادات Control Deck).",
  "السماح بتغيير Sonar من الهاتف",
  "المزيج المعروض في وضع البث المباشر",
  "المراقبة (ما تسمعه أنت)",
  "البث (ما يسمعه البث)",
  "إظهار شريط ChatMix"
 ],
 "zh": [
  "Sonar 混音器",
  "SteelSeries Sonar 声道与 ChatMix（Windows，需要在 Control Deck 设置中开启 Sonar）。",
  "允许从手机更改 Sonar",
  "主播模式下显示的混音",
  "监听（你听到的）",
  "直播（直播听到的）",
  "显示 ChatMix 滑块"
 ],
 "zh-Hant": [
  "Sonar 混音器",
  "SteelSeries Sonar 聲道與 ChatMix（Windows，需要在 Control Deck 設定中開啟 Sonar）。",
  "允許從手機變更 Sonar",
  "實況主模式下顯示的混音",
  "監聽（你聽到的）",
  "直播（直播聽到的）",
  "顯示 ChatMix 滑桿"
 ],
 "ja": [
  "Sonar ミキサー",
  "SteelSeries Sonar のチャンネルと ChatMix（Windows、Control Deck の設定で Sonar をオンにする必要があります）。",
  "電話から Sonar の変更を許可",
  "ストリーマーモードで表示するミックス",
  "モニタリング（あなたが聞く音）",
  "配信（配信に流れる音）",
  "ChatMix スライダーを表示"
 ],
 "ko": [
  "Sonar 믹서",
  "SteelSeries Sonar 채널과 ChatMix (Windows, Control Deck 설정에서 Sonar를 켜야 함).",
  "휴대폰에서 Sonar 변경 허용",
  "스트리머 모드에서 표시할 믹스",
  "모니터링 (내가 듣는 소리)",
  "스트리밍 (방송이 듣는 소리)",
  "ChatMix 슬라이더 표시"
 ],
 "fa": [
  "میکسر Sonar",
  "کانال‌های SteelSeries Sonar و ChatMix (Windows؛ Sonar باید در تنظیمات Control Deck روشن باشد).",
  "اجازه تغییر Sonar از گوشی",
  "میکس نمایش‌داده‌شده در حالت استریمر",
  "مانیتورینگ (آنچه می‌شنوید)",
  "پخش (آنچه استریم می‌شنود)",
  "نمایش لغزنده ChatMix"
 ]
};
const I18n = window.PhoneBoxI18n;
if (I18n) {
  for (const [lang, texts] of Object.entries(T)) {
    const table = I18n.PANEL[lang] || (I18n.PANEL[lang] = {});
    KEYS.forEach((key, i) => { if (texts[i] && !(key in table)) table[key] = texts[i]; });
  }
  // the widget's name, description and options in the layout editor (tc())
  for (const [lang, texts] of Object.entries(CATALOG)) {
    const table = I18n.CATALOG[lang] || (I18n.CATALOG[lang] = {});
    CATALOG_KEYS.forEach((key, i) => { if (!(key in table)) table[key] = texts[i]; });
  }
  for (const [lang, [label, hint]] of Object.entries(SETTINGS)) {
    const table = I18n.STRINGS[lang] || (I18n.STRINGS[lang] = {});
    if (!('s.cd.sonar' in table)) table['s.cd.sonar'] = label;
    if (!('s.cd.sonarHint' in table)) table['s.cd.sonarHint'] = hint;
  }
}
})();
