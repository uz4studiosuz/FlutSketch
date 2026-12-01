// Ready-made UI sections (written in UI script — the same form the agent uses).
// One tap inserts the section into the selected container (or the screen).

/** The section being dragged from the palette onto the canvas (its key), until the drop lands. */
export const sectionDrag: { key: string | null } = { key: null };

export interface Section {
  key: string;
  title: string;
  icon: string;
  script: string;
}

export const SECTIONS: Section[] = [
  {
    key: "profile",
    title: "Profil sarlavhasi",
    icon: "account_circle",
    script: `row profileHeader spacing=14 pad=16 bg=#FFFFFF round=20
  avatar profileAvatar "AK" radius=30
  column profileInfo spacing=2 crossAxis=start w=fill
    text profileName "Aziza Karimova" fontSize=18 weight=w700
    text profileMail "aziza@mail.uz" color=#6B7280 fontSize=13
  iconbutton profileEdit edit`,
  },
  {
    key: "stats",
    title: "Statistika (2×2)",
    icon: "grid_view",
    script: `grid statsGrid columns=2 spacing=12
  container stat1 bg=#EEF2FF pad=16 round=18
    column stat1Col spacing=4 crossAxis=start
      icon stat1Icon trending_up color=#4F46E5
      text stat1Value "12 480" fontSize=22 weight=w700
      text stat1Label "Daromad" color=#6B7280 fontSize=12
  container stat2 bg=#ECFDF5 pad=16 round=18
    column stat2Col spacing=4 crossAxis=start
      icon stat2Icon people color=#059669
      text stat2Value "1 204" fontSize=22 weight=w700
      text stat2Label "Mijozlar" color=#6B7280 fontSize=12
  container stat3 bg=#FFF7ED pad=16 round=18
    column stat3Col spacing=4 crossAxis=start
      icon stat3Icon shopping_cart color=#EA580C
      text stat3Value "318" fontSize=22 weight=w700
      text stat3Label "Buyurtmalar" color=#6B7280 fontSize=12
  container stat4 bg=#FDF2F8 pad=16 round=18
    column stat4Col spacing=4 crossAxis=start
      icon stat4Icon star color=#DB2777
      text stat4Value "4.9" fontSize=22 weight=w700
      text stat4Label "Reyting" color=#6B7280 fontSize=12`,
  },
  {
    key: "settings",
    title: "Sozlamalar ro'yxati",
    icon: "settings",
    script: `card settingsCard round=20 elevation=0
  column settingsList spacing=0
    listtile setNotif "Bildirishnomalar" icon=notifications subtitle="Yoqilgan"
    listtile setLang "Til" icon=language subtitle="O'zbekcha"
    listtile setTheme "Mavzu" icon=dark_mode subtitle="Avtomatik"
    listtile setAbout "Ilova haqida" icon=info`,
  },
  {
    key: "empty",
    title: "Bo'sh holat",
    icon: "inbox",
    script: `column emptyState spacing=8 crossAxis=center pad=32
  icon emptyIcon inbox size=56 color=#9CA3AF
  text emptyTitle "Hali hech narsa yo'q" fontSize=18 weight=w600 align=center
  text emptyText "Birinchi elementni qo'shing — u shu yerda ko'rinadi" color=#6B7280 align=center
  button emptyBtn "Qo'shish" icon=add`,
  },
  {
    key: "login",
    title: "Kirish formasi",
    icon: "login",
    script: `card loginCard round=24 elevation=0 padding=20
  column loginCol spacing=12
    text loginTitle "Xush kelibsiz 👋" fontSize=24 weight=w700
    text loginSub "Hisobingizga kiring" color=#6B7280
    textfield loginEmail "Email" prefixIcon=email keyboard=email
    textfield loginPass "Parol" prefixIcon=lock obscure=true
    button loginBtn "Kirish" icon=login w=fill height=50
    button loginForgot "Parolni unutdingizmi?" style=text`,
  },
  {
    key: "hero",
    title: "Hero banner",
    icon: "campaign",
    script: `container heroBanner bg=#4F46E5 bg2=#9333EA pad=24 round=24
  column heroCol spacing=10 crossAxis=start
    chip heroChip "Yangi ✨"
    text heroTitle "Ilovangizni bugun boshlang" fontSize=26 weight=w900 color=#FFFFFF
    text heroText "Tez, chiroyli va oson — hammasi bir joyda." color=#E0E7FF
    button heroBtn "Boshlash" icon=arrow_forward color=#FFFFFF textColor=#4F46E5`,
  },
  {
    key: "pricing",
    title: "Narxlar kartasi",
    icon: "sell",
    script: `card priceCard round=24 elevation=0 padding=20
  column priceCol spacing=10 crossAxis=start
    text priceName "Pro" fontSize=16 weight=w600 color=#4F46E5
    text priceValue "49 000 so'm / oy" fontSize=26 weight=w900
    text priceF1 "✓ Cheksiz loyihalar" color=#374151
    text priceF2 "✓ AI agent" color=#374151
    text priceF3 "✓ APK va web eksport" color=#374151
    button priceBtn "Tanlash" w=fill`,
  },
  {
    key: "product",
    title: "Mahsulot kartasi",
    icon: "shopping_bag",
    script: `card productCard round=20 elevation=0 padding=12
  column productCol spacing=8 crossAxis=stretch
    image productImage "https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=600" height=150 radius=14
    text productName "Olma (1 kg)" weight=w600
    row productRow mainAxis=spaceBetween
      text productPrice "14 000 so'm" color=#4F46E5 weight=w700
      iconbutton productAdd add_shopping_cart style=tonal`,
  },
  {
    key: "chat",
    title: "Chat",
    icon: "forum",
    script: `column chatCol spacing=8
  bubble chatMsg1 "Salom! Buyurtmam qachon keladi?" time=10:24
  bubble chatMsg2 "Assalomu alaykum! Bugun 18:00 gacha 🚚" mine=true time=10:25
  bubble chatMsg3 "Rahmat!" time=10:26
  row chatInput spacing=8
    textfield chatField "Xabar yozing…" w=fill variant=filled
    iconbutton chatSend send style=filled`,
  },
  {
    key: "bottomcta",
    title: "Pastki CTA panel",
    icon: "call_to_action",
    script: `container ctaBar bg=#FFFFFF pad=16 round=20 shadow=md
  row ctaRow spacing=12
    column ctaInfo spacing=2 crossAxis=start w=fill
      text ctaLabel "Jami" color=#6B7280 fontSize=12
      text ctaTotal "128 000 so'm" fontSize=20 weight=w700
    button ctaBtn "Buyurtma berish" icon=check_circle height=50`,
  },
];
