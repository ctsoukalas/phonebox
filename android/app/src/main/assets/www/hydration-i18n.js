// The text of the Hydration reminder widget (widgets/hydration.js) in every language: the panel's (i18n.js PANEL, for
// tp()) and the layout editor's catalogue (CATALOG, for tc()). The weekday names its "On these days" option lists come
// from the browser's own Intl data. Added at load only where a language has no text for a key yet. A plain script loaded
// right after extras-i18n.js on the panel and the settings page; "HH:MM" stays as typed.
(() => {
const PANEL_KEYS = [
  'Hydration', '{amount} to go', 'Goal reached!', 'Next reminder: {time}', 'Reminders are off', 'Time to drink water',
  'You have had {amount} of {goal} today', 'How much did you drink?', 'Snooze {n} min', 'Skip', 'Undo', 'Today',
  'Nothing logged yet today', 'Delete', 'Close', 'Last 7 days', 'Add', 'Other amount', '{n} days in a row',
];
const CATALOG_KEYS = [
  'Hydration reminder',
  'Reminds you to drink water between the hours and on the days you choose, asks how much you drank, and tracks your daily goal, the last 7 days and your streak. Kept on this phone only.',
  'Unit', 'Millilitres (ml)', 'Fluid ounces (fl oz)', 'Daily goal (in the unit above)', 'Glass sizes (one per line, in the unit above)',
  'Remind me to drink', 'Reminders from (HH:MM)', 'Reminders until (HH:MM)', 'Remind every N minutes', 'On these days',
  'Wait the full interval after each drink', 'Stop reminding once the goal is reached', 'Ask how much I drank after a reminder',
  'Vibrate with the reminder', 'Show the last 7 days',
];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const T = {
tr: {
  P: ['Su içme', '{amount} kaldı', 'Hedefe ulaşıldı!', 'Sonraki hatırlatma: {time}', 'Hatırlatmalar kapalı', 'Su içme zamanı', 'Bugün {goal} hedefinin {amount} kadarını içtiniz', 'Ne kadar içtiniz?', '{n} dk ertele', 'Atla', 'Geri al', 'Bugün', 'Bugün henüz kayıt yok', 'Sil', 'Kapat', 'Son 7 gün', 'Ekle', 'Başka miktar', '{n} gün üst üste'],
  C: ['Su içme hatırlatıcısı', 'Seçtiğiniz saatler arasında ve günlerde su içmenizi hatırlatır, ne kadar içtiğinizi sorar; günlük hedefinizi, son 7 günü ve serinizi takip eder. Yalnızca bu telefonda saklanır.', 'Birim', 'Mililitre (ml)', 'Sıvı ons (fl oz)', 'Günlük hedef (yukarıdaki birimle)', 'Bardak boyutları (her satıra bir tane, yukarıdaki birimle)', 'Su içmemi hatırlat', 'Hatırlatma başlangıcı (HH:MM)', 'Hatırlatma bitişi (HH:MM)', 'Her N dakikada bir hatırlat', 'Şu günlerde', 'Her içişten sonra tüm aralığı bekle', 'Hedefe ulaşınca hatırlatmayı durdur', 'Hatırlatmadan sonra ne kadar içtiğimi sor', 'Hatırlatmada titreştir', 'Son 7 günü göster'],
},
de: {
  P: ['Wasser trinken', 'Noch {amount}', 'Ziel erreicht!', 'Nächste Erinnerung: {time}', 'Erinnerungen sind aus', 'Zeit, Wasser zu trinken', 'Du hast heute {amount} von {goal} getrunken', 'Wie viel hast du getrunken?', '{n} Min. schlummern', 'Überspringen', 'Rückgängig', 'Heute', 'Heute noch nichts eingetragen', 'Löschen', 'Schließen', 'Letzte 7 Tage', 'Hinzufügen', 'Andere Menge', '{n} Tage in Folge'],
  C: ['Trink-Erinnerung', 'Erinnert dich zu den Uhrzeiten und an den Tagen deiner Wahl ans Wassertrinken, fragt, wie viel du getrunken hast, und verfolgt dein Tagesziel, die letzten 7 Tage und deine Serie. Bleibt nur auf diesem Telefon.', 'Einheit', 'Milliliter (ml)', 'Flüssigunzen (fl oz)', 'Tagesziel (in der Einheit oben)', 'Glasgrößen (eine pro Zeile, in der Einheit oben)', 'Ans Trinken erinnern', 'Erinnerungen ab (HH:MM)', 'Erinnerungen bis (HH:MM)', 'Alle N Minuten erinnern', 'An diesen Tagen', 'Nach jedem Trinken das volle Intervall abwarten', 'Nach Erreichen des Ziels nicht mehr erinnern', 'Nach einer Erinnerung fragen, wie viel ich getrunken habe', 'Bei der Erinnerung vibrieren', 'Die letzten 7 Tage zeigen'],
},
fr: {
  P: ['Hydratation', 'Encore {amount}', 'Objectif atteint !', 'Prochain rappel : {time}', 'Les rappels sont désactivés', 'C’est l’heure de boire de l’eau', 'Vous avez bu {amount} sur {goal} aujourd’hui', 'Combien avez-vous bu ?', 'Rappeler dans {n} min', 'Passer', 'Annuler', 'Aujourd’hui', 'Rien d’enregistré aujourd’hui', 'Supprimer', 'Fermer', '7 derniers jours', 'Ajouter', 'Autre quantité', '{n} jours d’affilée'],
  C: ['Rappel d’hydratation', 'Vous rappelle de boire de l’eau aux heures et les jours choisis, demande combien vous avez bu et suit votre objectif quotidien, les 7 derniers jours et votre série. Conservé sur ce téléphone uniquement.', 'Unité', 'Millilitres (ml)', 'Onces liquides (fl oz)', 'Objectif quotidien (dans l’unité ci-dessus)', 'Tailles de verre (une par ligne, dans l’unité ci-dessus)', 'Me rappeler de boire', 'Rappels à partir de (HH:MM)', 'Rappels jusqu’à (HH:MM)', 'Rappeler toutes les N minutes', 'Ces jours-là', 'Attendre l’intervalle complet après chaque verre', 'Arrêter les rappels une fois l’objectif atteint', 'Demander combien j’ai bu après un rappel', 'Vibrer lors du rappel', 'Afficher les 7 derniers jours'],
},
es: {
  P: ['Hidratación', 'Faltan {amount}', '¡Objetivo cumplido!', 'Próximo recordatorio: {time}', 'Los recordatorios están desactivados', 'Hora de beber agua', 'Hoy has bebido {amount} de {goal}', '¿Cuánto has bebido?', 'Posponer {n} min', 'Omitir', 'Deshacer', 'Hoy', 'Aún no hay nada registrado hoy', 'Eliminar', 'Cerrar', 'Últimos 7 días', 'Añadir', 'Otra cantidad', '{n} días seguidos'],
  C: ['Recordatorio de hidratación', 'Te recuerda beber agua entre las horas y en los días que elijas, pregunta cuánto has bebido y sigue tu objetivo diario, los últimos 7 días y tu racha. Se guarda solo en este teléfono.', 'Unidad', 'Mililitros (ml)', 'Onzas líquidas (fl oz)', 'Objetivo diario (en la unidad de arriba)', 'Tamaños de vaso (uno por línea, en la unidad de arriba)', 'Recordarme beber', 'Recordatorios desde (HH:MM)', 'Recordatorios hasta (HH:MM)', 'Recordar cada N minutos', 'Estos días', 'Esperar el intervalo completo después de cada bebida', 'Dejar de recordar al alcanzar el objetivo', 'Preguntar cuánto bebí después de un recordatorio', 'Vibrar con el recordatorio', 'Mostrar los últimos 7 días'],
},
it: {
  P: ['Idratazione', 'Mancano {amount}', 'Obiettivo raggiunto!', 'Prossimo promemoria: {time}', 'I promemoria sono disattivati', 'È ora di bere acqua', 'Oggi hai bevuto {amount} su {goal}', 'Quanto hai bevuto?', 'Posticipa di {n} min', 'Salta', 'Annulla', 'Oggi', 'Ancora niente registrato oggi', 'Elimina', 'Chiudi', 'Ultimi 7 giorni', 'Aggiungi', 'Altra quantità', '{n} giorni di fila'],
  C: ['Promemoria idratazione', 'Ti ricorda di bere acqua negli orari e nei giorni che scegli, chiede quanto hai bevuto e tiene traccia dell’obiettivo giornaliero, degli ultimi 7 giorni e della serie. Salvato solo su questo telefono.', 'Unità', 'Millilitri (ml)', 'Once liquide (fl oz)', 'Obiettivo giornaliero (nell’unità sopra)', 'Dimensioni dei bicchieri (una per riga, nell’unità sopra)', 'Ricordami di bere', 'Promemoria dalle (HH:MM)', 'Promemoria fino alle (HH:MM)', 'Ricorda ogni N minuti', 'In questi giorni', 'Attendi l’intervallo completo dopo ogni bevuta', 'Smetti di ricordare una volta raggiunto l’obiettivo', 'Chiedi quanto ho bevuto dopo un promemoria', 'Vibra con il promemoria', 'Mostra gli ultimi 7 giorni'],
},
pt: {
  P: ['Hidratação', 'Faltam {amount}', 'Objetivo atingido!', 'Próximo lembrete: {time}', 'Os lembretes estão desligados', 'Hora de beber água', 'Hoje bebeu {amount} de {goal}', 'Quanto bebeu?', 'Adiar {n} min', 'Saltar', 'Anular', 'Hoje', 'Ainda nada registado hoje', 'Eliminar', 'Fechar', 'Últimos 7 dias', 'Adicionar', 'Outra quantidade', '{n} dias seguidos'],
  C: ['Lembrete de hidratação', 'Lembra-o de beber água entre as horas e nos dias que escolher, pergunta quanto bebeu e acompanha o objetivo diário, os últimos 7 dias e a sua sequência. Guardado apenas neste telemóvel.', 'Unidade', 'Mililitros (ml)', 'Onças líquidas (fl oz)', 'Objetivo diário (na unidade acima)', 'Tamanhos de copo (um por linha, na unidade acima)', 'Lembrar-me de beber', 'Lembretes a partir das (HH:MM)', 'Lembretes até às (HH:MM)', 'Lembrar a cada N minutos', 'Nestes dias', 'Esperar o intervalo completo após cada bebida', 'Parar os lembretes ao atingir o objetivo', 'Perguntar quanto bebi após um lembrete', 'Vibrar com o lembrete', 'Mostrar os últimos 7 dias'],
},
'pt-BR': {
  P: ['Hidratação', 'Faltam {amount}', 'Meta atingida!', 'Próximo lembrete: {time}', 'Os lembretes estão desativados', 'Hora de beber água', 'Hoje você bebeu {amount} de {goal}', 'Quanto você bebeu?', 'Adiar {n} min', 'Pular', 'Desfazer', 'Hoje', 'Nada registrado hoje ainda', 'Excluir', 'Fechar', 'Últimos 7 dias', 'Adicionar', 'Outra quantidade', '{n} dias seguidos'],
  C: ['Lembrete de hidratação', 'Lembra você de beber água entre os horários e nos dias que escolher, pergunta quanto você bebeu e acompanha sua meta diária, os últimos 7 dias e sua sequência. Fica salvo só neste celular.', 'Unidade', 'Mililitros (ml)', 'Onças líquidas (fl oz)', 'Meta diária (na unidade acima)', 'Tamanhos de copo (um por linha, na unidade acima)', 'Lembrar-me de beber', 'Lembretes a partir de (HH:MM)', 'Lembretes até (HH:MM)', 'Lembrar a cada N minutos', 'Nestes dias', 'Esperar o intervalo completo depois de cada bebida', 'Parar de lembrar ao atingir a meta', 'Perguntar quanto bebi depois de um lembrete', 'Vibrar com o lembrete', 'Mostrar os últimos 7 dias'],
},
ro: {
  P: ['Hidratare', 'Mai ai {amount}', 'Obiectiv atins!', 'Următorul memento: {time}', 'Mementourile sunt oprite', 'E timpul să bei apă', 'Azi ai băut {amount} din {goal}', 'Cât ai băut?', 'Amână {n} min', 'Sari peste', 'Anulează', 'Azi', 'Nimic înregistrat azi', 'Șterge', 'Închide', 'Ultimele 7 zile', 'Adaugă', 'Altă cantitate', '{n} zile la rând'],
  C: ['Memento de hidratare', 'Îți amintește să bei apă între orele și în zilele alese, te întreabă cât ai băut și urmărește obiectivul zilnic, ultimele 7 zile și seria ta. Păstrat doar pe acest telefon.', 'Unitate', 'Mililitri (ml)', 'Uncii lichide (fl oz)', 'Obiectiv zilnic (în unitatea de mai sus)', 'Mărimi de pahar (câte una pe rând, în unitatea de mai sus)', 'Amintește-mi să beau', 'Mementouri de la (HH:MM)', 'Mementouri până la (HH:MM)', 'Amintește la fiecare N minute', 'În aceste zile', 'Așteaptă intervalul întreg după fiecare pahar', 'Oprește mementourile după atingerea obiectivului', 'Întreabă cât am băut după un memento', 'Vibrează la memento', 'Arată ultimele 7 zile'],
},
nl: {
  P: ['Hydratatie', 'Nog {amount}', 'Doel bereikt!', 'Volgende herinnering: {time}', 'Herinneringen staan uit', 'Tijd om water te drinken', 'Je hebt vandaag {amount} van {goal} gedronken', 'Hoeveel heb je gedronken?', '{n} min sluimeren', 'Overslaan', 'Ongedaan maken', 'Vandaag', 'Vandaag nog niets ingevoerd', 'Verwijderen', 'Sluiten', 'Afgelopen 7 dagen', 'Toevoegen', 'Andere hoeveelheid', '{n} dagen op rij'],
  C: ['Drinkherinnering', 'Herinnert je eraan water te drinken tussen de uren en op de dagen die je kiest, vraagt hoeveel je hebt gedronken en houdt je dagdoel, de afgelopen 7 dagen en je reeks bij. Blijft alleen op deze telefoon.', 'Eenheid', 'Milliliter (ml)', 'Vloeibare ounces (fl oz)', 'Dagdoel (in de eenheid hierboven)', 'Glasmaten (één per regel, in de eenheid hierboven)', 'Herinner me eraan te drinken', 'Herinneringen vanaf (HH:MM)', 'Herinneringen tot (HH:MM)', 'Elke N minuten herinneren', 'Op deze dagen', 'Na elk glas het volledige interval wachten', 'Stoppen met herinneren zodra het doel is bereikt', 'Na een herinnering vragen hoeveel ik heb gedronken', 'Trillen bij de herinnering', 'De afgelopen 7 dagen tonen'],
},
pl: {
  P: ['Nawodnienie', 'Zostało {amount}', 'Cel osiągnięty!', 'Następne przypomnienie: {time}', 'Przypomnienia są wyłączone', 'Czas napić się wody', 'Dziś wypito {amount} z {goal}', 'Ile wypito?', 'Drzemka {n} min', 'Pomiń', 'Cofnij', 'Dziś', 'Dziś jeszcze nic nie zapisano', 'Usuń', 'Zamknij', 'Ostatnie 7 dni', 'Dodaj', 'Inna ilość', '{n} dni z rzędu'],
  C: ['Przypomnienie o piciu wody', 'Przypomina o piciu wody w wybranych godzinach i dniach, pyta, ile wypito, i śledzi dzienny cel, ostatnie 7 dni oraz serię. Przechowywane tylko na tym telefonie.', 'Jednostka', 'Mililitry (ml)', 'Uncje płynu (fl oz)', 'Dzienny cel (w jednostce powyżej)', 'Rozmiary szklanek (po jednym w wierszu, w jednostce powyżej)', 'Przypominaj mi o piciu', 'Przypomnienia od (HH:MM)', 'Przypomnienia do (HH:MM)', 'Przypominaj co N minut', 'W te dni', 'Po każdym napiciu się odczekaj pełny odstęp', 'Przestań przypominać po osiągnięciu celu', 'Po przypomnieniu zapytaj, ile wypito', 'Wibruj przy przypomnieniu', 'Pokaż ostatnie 7 dni'],
},
ru: {
  P: ['Вода', 'Осталось {amount}', 'Цель достигнута!', 'Следующее напоминание: {time}', 'Напоминания выключены', 'Пора выпить воды', 'Сегодня выпито {amount} из {goal}', 'Сколько вы выпили?', 'Отложить на {n} мин', 'Пропустить', 'Отменить', 'Сегодня', 'Сегодня пока ничего не записано', 'Удалить', 'Закрыть', 'Последние 7 дней', 'Добавить', 'Другое количество', '{n} дн. подряд'],
  C: ['Напоминание пить воду', 'Напоминает пить воду в выбранные часы и дни, спрашивает, сколько вы выпили, и отслеживает дневную цель, последние 7 дней и серию. Хранится только на этом телефоне.', 'Единица', 'Миллилитры (ml)', 'Жидкие унции (fl oz)', 'Дневная цель (в единице выше)', 'Объёмы стаканов (по одному в строке, в единице выше)', 'Напоминать пить воду', 'Напоминания с (HH:MM)', 'Напоминания до (HH:MM)', 'Напоминать каждые N минут', 'В эти дни', 'Ждать полный интервал после каждого стакана', 'Не напоминать после достижения цели', 'Спрашивать, сколько я выпил, после напоминания', 'Вибрировать при напоминании', 'Показывать последние 7 дней'],
},
el: {
  P: ['Ενυδάτωση', 'Απομένουν {amount}', 'Ο στόχος επιτεύχθηκε!', 'Επόμενη υπενθύμιση: {time}', 'Οι υπενθυμίσεις είναι απενεργοποιημένες', 'Ώρα να πιεις νερό', 'Σήμερα ήπιες {amount} από {goal}', 'Πόσο ήπιες;', 'Αναβολή {n} λεπτά', 'Παράλειψη', 'Αναίρεση', 'Σήμερα', 'Τίποτα καταγεγραμμένο σήμερα', 'Διαγραφή', 'Κλείσιμο', 'Τελευταίες 7 ημέρες', 'Προσθήκη', 'Άλλη ποσότητα', '{n} ημέρες στη σειρά'],
  C: ['Υπενθύμιση ενυδάτωσης', 'Σου θυμίζει να πίνεις νερό στις ώρες και τις ημέρες που επιλέγεις, ρωτά πόσο ήπιες και παρακολουθεί τον ημερήσιο στόχο, τις τελευταίες 7 ημέρες και το σερί σου. Αποθηκεύεται μόνο σε αυτό το τηλέφωνο.', 'Μονάδα', 'Χιλιοστόλιτρα (ml)', 'Υγρές ουγγιές (fl oz)', 'Ημερήσιος στόχος (στη μονάδα παραπάνω)', 'Μεγέθη ποτηριού (ένα ανά γραμμή, στη μονάδα παραπάνω)', 'Θύμισέ μου να πίνω νερό', 'Υπενθυμίσεις από (HH:MM)', 'Υπενθυμίσεις έως (HH:MM)', 'Υπενθύμιση κάθε N λεπτά', 'Αυτές τις ημέρες', 'Αναμονή όλου του διαστήματος μετά από κάθε ποτήρι', 'Διακοπή υπενθυμίσεων όταν επιτευχθεί ο στόχος', 'Ερώτηση πόσο ήπια μετά από υπενθύμιση', 'Δόνηση με την υπενθύμιση', 'Εμφάνιση των τελευταίων 7 ημερών'],
},
vi: {
  P: ['Uống nước', 'Còn {amount}', 'Đã đạt mục tiêu!', 'Nhắc tiếp theo: {time}', 'Đã tắt nhắc nhở', 'Đến giờ uống nước', 'Hôm nay bạn đã uống {amount} trên {goal}', 'Bạn đã uống bao nhiêu?', 'Báo lại sau {n} phút', 'Bỏ qua', 'Hoàn tác', 'Hôm nay', 'Hôm nay chưa ghi gì', 'Xóa', 'Đóng', '7 ngày qua', 'Thêm', 'Lượng khác', '{n} ngày liên tiếp'],
  C: ['Nhắc uống nước', 'Nhắc bạn uống nước trong khung giờ và vào các ngày bạn chọn, hỏi bạn đã uống bao nhiêu và theo dõi mục tiêu hằng ngày, 7 ngày qua và chuỗi ngày của bạn. Chỉ lưu trên điện thoại này.', 'Đơn vị', 'Mililít (ml)', 'Ounce chất lỏng (fl oz)', 'Mục tiêu hằng ngày (theo đơn vị ở trên)', 'Cỡ ly (mỗi dòng một cỡ, theo đơn vị ở trên)', 'Nhắc tôi uống nước', 'Nhắc từ (HH:MM)', 'Nhắc đến (HH:MM)', 'Nhắc mỗi N phút', 'Vào các ngày này', 'Chờ đủ khoảng thời gian sau mỗi lần uống', 'Ngừng nhắc khi đạt mục tiêu', 'Hỏi tôi đã uống bao nhiêu sau mỗi lần nhắc', 'Rung khi nhắc', 'Hiện 7 ngày qua'],
},
zh: {
  P: ['喝水', '还差 {amount}', '已达成目标！', '下次提醒：{time}', '提醒已关闭', '该喝水了', '今天已喝 {amount}，目标 {goal}', '你喝了多少？', '{n} 分钟后再提醒', '跳过', '撤销', '今天', '今天还没有记录', '删除', '关闭', '最近 7 天', '添加', '其他量', '连续 {n} 天'],
  C: ['喝水提醒', '在你选择的时间段和日期提醒你喝水，询问你喝了多少，并记录每日目标、最近 7 天和连续天数。仅保存在这部手机上。', '单位', '毫升 (ml)', '液量盎司 (fl oz)', '每日目标（使用上面的单位）', '杯子容量（每行一个，使用上面的单位）', '提醒我喝水', '提醒开始时间 (HH:MM)', '提醒结束时间 (HH:MM)', '每 N 分钟提醒一次', '在这些日子', '每次喝水后等待完整间隔', '达成目标后停止提醒', '提醒后询问我喝了多少', '提醒时振动', '显示最近 7 天'],
},
ja: {
  P: ['水分補給', 'あと {amount}', '目標達成！', '次のリマインダー：{time}', 'リマインダーはオフです', '水を飲む時間です', '今日は {goal} のうち {amount} 飲みました', 'どれくらい飲みましたか？', '{n} 分後に再通知', 'スキップ', '元に戻す', '今日', '今日はまだ記録がありません', '削除', '閉じる', '過去 7 日間', '追加', 'その他の量', '{n} 日連続'],
  C: ['水分補給リマインダー', '選んだ時間帯と曜日に水を飲むよう知らせ、飲んだ量を尋ね、1 日の目標、過去 7 日間、連続記録を記録します。このスマートフォンにのみ保存されます。', '単位', 'ミリリットル (ml)', '液量オンス (fl oz)', '1 日の目標（上の単位で）', 'コップのサイズ（1 行に 1 つ、上の単位で）', '水を飲むよう知らせる', 'リマインダー開始 (HH:MM)', 'リマインダー終了 (HH:MM)', 'N 分ごとに知らせる', 'この曜日', '飲むたびに間隔をリセットする', '目標を達成したら知らせない', 'リマインダーの後に飲んだ量を尋ねる', 'リマインダーで振動する', '過去 7 日間を表示'],
},
ko: {
  P: ['수분 섭취', '{amount} 남음', '목표 달성!', '다음 알림: {time}', '알림이 꺼져 있습니다', '물 마실 시간이에요', '오늘 {goal} 중 {amount} 마셨어요', '얼마나 마셨나요?', '{n}분 후 다시 알림', '건너뛰기', '실행 취소', '오늘', '오늘은 아직 기록이 없습니다', '삭제', '닫기', '최근 7일', '추가', '다른 양', '{n}일 연속'],
  C: ['물 마시기 알림', '선택한 시간대와 요일에 물을 마시도록 알려 주고, 얼마나 마셨는지 묻고, 하루 목표, 최근 7일, 연속 기록을 추적합니다. 이 휴대폰에만 저장됩니다.', '단위', '밀리리터 (ml)', '액량 온스 (fl oz)', '하루 목표 (위의 단위)', '컵 크기 (한 줄에 하나, 위의 단위)', '물 마시라고 알려 주기', '알림 시작 (HH:MM)', '알림 종료 (HH:MM)', 'N분마다 알림', '이 요일에', '마실 때마다 전체 간격을 다시 기다리기', '목표를 달성하면 알림 중지', '알림 후 얼마나 마셨는지 묻기', '알림 시 진동', '최근 7일 표시'],
},
id: {
  P: ['Hidrasi', '{amount} lagi', 'Target tercapai!', 'Pengingat berikutnya: {time}', 'Pengingat nonaktif', 'Waktunya minum air', 'Hari ini Anda sudah minum {amount} dari {goal}', 'Berapa banyak yang Anda minum?', 'Tunda {n} menit', 'Lewati', 'Urungkan', 'Hari ini', 'Belum ada catatan hari ini', 'Hapus', 'Tutup', '7 hari terakhir', 'Tambah', 'Jumlah lain', '{n} hari berturut-turut'],
  C: ['Pengingat minum air', 'Mengingatkan Anda minum air di antara jam dan pada hari yang Anda pilih, menanyakan berapa banyak yang Anda minum, dan mencatat target harian, 7 hari terakhir, serta rentetan Anda. Hanya disimpan di ponsel ini.', 'Satuan', 'Mililiter (ml)', 'Ons cairan (fl oz)', 'Target harian (dalam satuan di atas)', 'Ukuran gelas (satu per baris, dalam satuan di atas)', 'Ingatkan saya untuk minum', 'Pengingat mulai (HH:MM)', 'Pengingat sampai (HH:MM)', 'Ingatkan setiap N menit', 'Pada hari-hari ini', 'Tunggu interval penuh setelah setiap minum', 'Berhenti mengingatkan setelah target tercapai', 'Tanyakan berapa banyak yang saya minum setelah pengingat', 'Getar saat pengingat', 'Tampilkan 7 hari terakhir'],
},
th: {
  P: ['ดื่มน้ำ', 'เหลืออีก {amount}', 'ถึงเป้าหมายแล้ว!', 'การเตือนครั้งถัดไป: {time}', 'ปิดการเตือนอยู่', 'ถึงเวลาดื่มน้ำแล้ว', 'วันนี้คุณดื่มไปแล้ว {amount} จาก {goal}', 'คุณดื่มไปเท่าไร?', 'เลื่อน {n} นาที', 'ข้าม', 'เลิกทำ', 'วันนี้', 'วันนี้ยังไม่มีการบันทึก', 'ลบ', 'ปิด', '7 วันที่ผ่านมา', 'เพิ่ม', 'ปริมาณอื่น', 'ติดต่อกัน {n} วัน'],
  C: ['เตือนดื่มน้ำ', 'เตือนให้คุณดื่มน้ำในช่วงเวลาและวันที่คุณเลือก ถามว่าคุณดื่มไปเท่าไร และติดตามเป้าหมายรายวัน 7 วันที่ผ่านมา และจำนวนวันติดต่อกัน เก็บไว้ในโทรศัพท์เครื่องนี้เท่านั้น', 'หน่วย', 'มิลลิลิตร (ml)', 'ออนซ์ของเหลว (fl oz)', 'เป้าหมายรายวัน (ในหน่วยด้านบน)', 'ขนาดแก้ว (บรรทัดละหนึ่งขนาด ในหน่วยด้านบน)', 'เตือนให้ฉันดื่มน้ำ', 'เริ่มเตือนตั้งแต่ (HH:MM)', 'เตือนถึง (HH:MM)', 'เตือนทุก N นาที', 'ในวันเหล่านี้', 'รอให้ครบช่วงเวลาหลังดื่มแต่ละครั้ง', 'หยุดเตือนเมื่อถึงเป้าหมาย', 'ถามว่าฉันดื่มไปเท่าไรหลังการเตือน', 'สั่นเมื่อเตือน', 'แสดง 7 วันที่ผ่านมา'],
},
uk: {
  P: ['Вода', 'Залишилося {amount}', 'Мети досягнуто!', 'Наступне нагадування: {time}', 'Нагадування вимкнено', 'Час випити води', 'Сьогодні випито {amount} з {goal}', 'Скільки ви випили?', 'Відкласти на {n} хв', 'Пропустити', 'Скасувати', 'Сьогодні', 'Сьогодні ще нічого не записано', 'Видалити', 'Закрити', 'Останні 7 днів', 'Додати', 'Інша кількість', '{n} дн. поспіль'],
  C: ['Нагадування пити воду', 'Нагадує пити воду у вибрані години та дні, питає, скільки ви випили, і відстежує денну мету, останні 7 днів і серію. Зберігається лише на цьому телефоні.', 'Одиниця', 'Мілілітри (ml)', 'Рідкі унції (fl oz)', 'Денна мета (в одиниці вище)', 'Об’єми склянок (по одному в рядку, в одиниці вище)', 'Нагадувати пити воду', 'Нагадування з (HH:MM)', 'Нагадування до (HH:MM)', 'Нагадувати кожні N хвилин', 'У ці дні', 'Чекати повний інтервал після кожної склянки', 'Не нагадувати після досягнення мети', 'Питати, скільки я випив, після нагадування', 'Вібрувати під час нагадування', 'Показувати останні 7 днів'],
},
hi: {
  P: ['पानी', '{amount} बाकी', 'लक्ष्य पूरा!', 'अगला रिमाइंडर: {time}', 'रिमाइंडर बंद हैं', 'पानी पीने का समय', 'आज आपने {goal} में से {amount} पिया', 'आपने कितना पिया?', '{n} मिनट बाद याद दिलाएँ', 'छोड़ें', 'पहले जैसा करें', 'आज', 'आज अभी तक कुछ दर्ज नहीं', 'हटाएँ', 'बंद करें', 'पिछले 7 दिन', 'जोड़ें', 'दूसरी मात्रा', 'लगातार {n} दिन'],
  C: ['पानी पीने का रिमाइंडर', 'आपके चुने घंटों और दिनों में पानी पीने की याद दिलाता है, पूछता है कि आपने कितना पिया, और आपके रोज़ के लक्ष्य, पिछले 7 दिनों और लगातार दिनों का हिसाब रखता है। सिर्फ़ इसी फ़ोन पर रखा जाता है।', 'इकाई', 'मिलीलीटर (ml)', 'फ़्लूइड आउंस (fl oz)', 'रोज़ का लक्ष्य (ऊपर वाली इकाई में)', 'गिलास के आकार (हर पंक्ति में एक, ऊपर वाली इकाई में)', 'मुझे पानी पीने की याद दिलाएँ', 'रिमाइंडर कब से (HH:MM)', 'रिमाइंडर कब तक (HH:MM)', 'हर N मिनट में याद दिलाएँ', 'इन दिनों में', 'हर बार पीने के बाद पूरा अंतराल रुकें', 'लक्ष्य पूरा होने पर याद दिलाना बंद करें', 'रिमाइंडर के बाद पूछें कि मैंने कितना पिया', 'रिमाइंडर पर वाइब्रेट करें', 'पिछले 7 दिन दिखाएँ'],
},
cs: {
  P: ['Pitný režim', 'Zbývá {amount}', 'Cíl splněn!', 'Další připomenutí: {time}', 'Připomenutí jsou vypnutá', 'Čas napít se vody', 'Dnes vypito {amount} z {goal}', 'Kolik jste vypili?', 'Odložit o {n} min', 'Přeskočit', 'Zpět', 'Dnes', 'Dnes zatím nic nezapsáno', 'Smazat', 'Zavřít', 'Posledních 7 dní', 'Přidat', 'Jiné množství', '{n} dní v řadě'],
  C: ['Připomínka pití vody', 'Připomíná pití vody ve zvolených hodinách a dnech, ptá se, kolik jste vypili, a sleduje denní cíl, posledních 7 dní a sérii. Uloženo jen v tomto telefonu.', 'Jednotka', 'Mililitry (ml)', 'Tekuté unce (fl oz)', 'Denní cíl (v jednotce výše)', 'Velikosti sklenic (jedna na řádek, v jednotce výše)', 'Připomínat mi pití', 'Připomenutí od (HH:MM)', 'Připomenutí do (HH:MM)', 'Připomínat každých N minut', 'V tyto dny', 'Po každém napití čekat celý interval', 'Po splnění cíle přestat připomínat', 'Po připomenutí se zeptat, kolik jsem vypil', 'Vibrovat při připomenutí', 'Zobrazit posledních 7 dní'],
},
ar: {
  P: ['شرب الماء', 'تبقّى {amount}', 'تحقّق الهدف!', 'التذكير التالي: {time}', 'التذكيرات متوقفة', 'حان وقت شرب الماء', 'شربت اليوم {amount} من {goal}', 'كم شربت؟', 'غفوة {n} دقيقة', 'تخطٍّ', 'تراجع', 'اليوم', 'لم يُسجَّل شيء اليوم بعد', 'حذف', 'إغلاق', 'آخر 7 أيام', 'إضافة', 'كمية أخرى', '{n} أيام متتالية'],
  C: ['تذكير شرب الماء', 'يذكّرك بشرب الماء بين الساعات وفي الأيام التي تختارها، ويسألك كم شربت، ويتابع هدفك اليومي وآخر 7 أيام وسلسلتك. يُحفظ على هذا الهاتف فقط.', 'الوحدة', 'مليلتر (ml)', 'أونصة سائلة (fl oz)', 'الهدف اليومي (بالوحدة أعلاه)', 'أحجام الأكواب (واحد في كل سطر، بالوحدة أعلاه)', 'ذكّرني بشرب الماء', 'التذكيرات من (HH:MM)', 'التذكيرات حتى (HH:MM)', 'ذكّرني كل N دقيقة', 'في هذه الأيام', 'انتظر الفترة كاملة بعد كل مرة أشرب فيها', 'أوقف التذكير عند تحقيق الهدف', 'اسألني كم شربت بعد التذكير', 'اهتزاز مع التذكير', 'إظهار آخر 7 أيام'],
},
fa: {
  P: ['آب', '{amount} مانده', 'به هدف رسیدید!', 'یادآوری بعدی: {time}', 'یادآوری‌ها خاموش است', 'وقت نوشیدن آب است', 'امروز {amount} از {goal} نوشیده‌اید', 'چقدر نوشیدید؟', 'تعویق {n} دقیقه', 'رد کردن', 'واگرد', 'امروز', 'امروز هنوز چیزی ثبت نشده', 'حذف', 'بستن', '۷ روز گذشته', 'افزودن', 'مقدار دیگر', '{n} روز پشت سر هم'],
  C: ['یادآور نوشیدن آب', 'در ساعت‌ها و روزهایی که انتخاب می‌کنید نوشیدن آب را یادآوری می‌کند، می‌پرسد چقدر نوشیده‌اید و هدف روزانه، ۷ روز گذشته و رکورد پیاپی شما را دنبال می‌کند. فقط روی همین گوشی نگه داشته می‌شود.', 'واحد', 'میلی‌لیتر (ml)', 'اونس مایع (fl oz)', 'هدف روزانه (به واحد بالا)', 'اندازه لیوان‌ها (هر خط یکی، به واحد بالا)', 'نوشیدن آب را یادآوری کن', 'یادآوری از (HH:MM)', 'یادآوری تا (HH:MM)', 'هر N دقیقه یادآوری کن', 'در این روزها', 'پس از هر بار نوشیدن کل فاصله را صبر کن', 'پس از رسیدن به هدف یادآوری نکن', 'پس از یادآوری بپرس چقدر نوشیدم', 'لرزش هنگام یادآوری', 'نمایش ۷ روز گذشته'],
},
'zh-Hant': {
  P: ['喝水', '還差 {amount}', '已達成目標！', '下次提醒：{time}', '提醒已關閉', '該喝水了', '今天已喝 {amount}，目標 {goal}', '你喝了多少？', '{n} 分鐘後再提醒', '略過', '復原', '今天', '今天還沒有紀錄', '刪除', '關閉', '最近 7 天', '新增', '其他份量', '連續 {n} 天'],
  C: ['喝水提醒', '在你選擇的時段和日子提醒你喝水，詢問你喝了多少，並記錄每日目標、最近 7 天與連續天數。只儲存在這支手機上。', '單位', '毫升 (ml)', '液量盎司 (fl oz)', '每日目標（使用上方的單位）', '杯子容量（每行一個，使用上方的單位）', '提醒我喝水', '提醒開始時間 (HH:MM)', '提醒結束時間 (HH:MM)', '每 N 分鐘提醒一次', '在這些日子', '每次喝水後等待完整間隔', '達成目標後停止提醒', '提醒後詢問我喝了多少', '提醒時震動', '顯示最近 7 天'],
},
};
// a weekday's name in a language, from Intl: 1 January 2024 was a Monday
const weekday = (lang, i) => {
  try {
    const s = new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(new Date(2024, 0, 1 + i));
    return s.charAt(0).toLocaleUpperCase(lang) + s.slice(1);
  } catch (_) { return ''; }
};
const I18n = window.PhoneBoxI18n;
if (I18n) {
  const fill = (into, keys, texts) => {
    if (!texts) return;
    keys.forEach((key, i) => { if (texts[i] && !(key in into)) into[key] = texts[i]; });
  };
  const langs = new Set([...Object.keys(T), ...(I18n.LANGUAGES || []).map((l) => l.code)]);
  for (const lang of langs) {
    if (lang === 'en') continue;
    const { P, C } = T[lang] || {};
    fill(I18n.PANEL[lang] || (I18n.PANEL[lang] = {}), PANEL_KEYS, P);
    const cat = I18n.CATALOG[lang] || (I18n.CATALOG[lang] = {});
    fill(cat, CATALOG_KEYS, C);
    fill(cat, WEEKDAYS, WEEKDAYS.map((_, i) => weekday(lang, i)));
  }
}
window.PhoneBoxHydrationI18n = { PANEL_KEYS, CATALOG_KEYS, T }; // for the tests
})();
