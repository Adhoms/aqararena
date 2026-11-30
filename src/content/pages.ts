// Text of the About, Privacy and Terms pages, in Arabic and English.
// Keep both languages saying the same thing; update `updated` whenever the text changes.

export type Section = { heading: string; paragraphs?: string[]; bullets?: string[] };
export type InfoPage = { title: string; description: string; intro: string; sections: Section[] };
type Pages = Record<"about" | "privacy" | "terms", Record<"ar" | "en", InfoPage>>;

// LEGAL REVIEW before launch (spec sections 9 and 12): the AqarArena Sales client-data clauses (privacy
// section 8, terms section 5, in both languages) are a draft by the team, not yet read by a lawyer.
// What they say about deletion is what src/lib/sales/client-erasure.ts does (and, for a whole developer,
// deleteDeveloper in src/app/admin/actions.ts): change them together.
export const PAGES_UPDATED = "2026-11-30";

export const PAGES: Pages = {
  about: {
    ar: {
      title: "عن AqarArena",
      description: "AqarArena دليل محايد لمشروعات المطورين العقاريين في مصر: الأسعار وأنظمة السداد والماستر بلان وأرقام المطور الرسمية في مكان واحد.",
      intro:
        "AqarArena دليل محايد لكل مشروعات المطورين العقاريين في مصر. هدفنا بسيط: إن أي حد بيدوّر على وحدة يلاقي الأرقام الحقيقية قدامه بوضوح، ويقارن بين المشروعات بنفس المعايير، ويتواصل مع المطور مباشرة.",
      sections: [
        {
          heading: "إيه اللي بنقدمه",
          bullets: [
            "صفحة لكل مشروع فيها الأسعار وأنظمة السداد ونماذج الوحدات والماستر بلان والصور والموقع.",
            "مقارنة بين المشروعات جنب بعض، وبحث بالميزانية: المقدم اللي معاك والقسط اللي تقدر عليه.",
            "خريطة لكل المشروعات، وأدلة للمناطق، وتنبيه بتاريخ آخر تحديث للأسعار.",
            "أرقام التواصل الرسمية للمطور، من غير وسيط.",
          ],
        },
        {
          heading: "مبادئنا",
          bullets: [
            "الحياد: مش بنبيع ولا بنأجّر ولا بنتوسط، ومش بناخد عمولة من المشتري على أي صفقة.",
            "الوضوح: بنعرض المقدم بالجنيه والقسط لنفس الخطة، ومش بنخبّي أي رسوم معروفة.",
            "الدقة: البيانات بتيجي من المطورين وبتتراجع قبل النشر، وتاريخ آخر تحديث ظاهر على الأسعار.",
            "المساواة: كل مشروع بيتقارن بنفس المعايير، والمشروعات المميزة (المدفوعة) متعلّم عليها بوضوح.",
          ],
        },
        {
          heading: "للمطورين العقاريين",
          paragraphs: [
            "عرض المشروعات على AqarArena مجاني. المطور بيضيف مشروعاته وأسعاره وصوره بنفسه من بوابة المطورين، وفريقنا بيراجع البيانات قبل ما تظهر. وبنقدّم كمان باقات اختيارية للظهور المميز، وكلها متعلّم عليها للزوار.",
          ],
        },
        {
          heading: "تواصل معنا",
          paragraphs: ["عندك اقتراح أو شكوى أو محتاج مساعدة؟ راسلنا من صفحة تواصل معنا أو على البريد الإلكتروني الموضح فيها، وهنرد عليك في أقرب وقت."],
        },
      ],
    },
    en: {
      title: "About AqarArena",
      description: "AqarArena is a neutral guide to real-estate developer projects in Egypt: prices, payment plans, master plans and official developer numbers in one place.",
      intro:
        "AqarArena is a neutral guide to every developer project in Egypt. Our aim is simple: anyone looking for a home should see the real numbers clearly, compare projects on the same terms, and reach the developer directly.",
      sections: [
        {
          heading: "What we offer",
          bullets: [
            "A page for every project with prices, payment plans, unit types, master plan, photos and location.",
            "Side-by-side comparison, and budget search: the cash you have for the down payment and the monthly installment you can afford.",
            "A map of every project, area guides, and the date prices were last updated.",
            "The developer's official contact numbers, with no broker in between.",
          ],
        },
        {
          heading: "Our principles",
          bullets: [
            "Neutral: we don't sell, rent or broker, and we take no commission from buyers on any sale.",
            "Clear: we show the down payment in EGP next to the installment of the same plan, and hide no known fees.",
            "Accurate: data comes from developers and is reviewed before it goes live; the last update date is shown on prices.",
            "Fair: every project is compared on the same terms, and featured (paid) listings are clearly marked.",
          ],
        },
        {
          heading: "For developers",
          paragraphs: [
            "Listing projects on AqarArena is free. Developers add their projects, prices and photos themselves through the developer portal, and our team reviews the data before it is published. Optional featured placements are available and are always marked for visitors.",
          ],
        },
        {
          heading: "Contact us",
          paragraphs: ["Have a suggestion, a complaint or a question? Write to us from the Contact page or at the email address shown there, and we'll get back to you soon."],
        },
      ],
    },
  },

  privacy: {
    ar: {
      title: "سياسة الخصوصية",
      description: "إزاي AqarArena بتجمع البيانات الشخصية وبتستخدمها وبتحميها، وحقوقك وفق قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020.",
      intro:
        "خصوصيتك مهمة لينا. السياسة دي بتشرح البيانات اللي بنجمعها لما تستخدم AqarArena، وبنستخدمها في إيه، ومين بيشوفها، وحقوقك فيها، وفقًا لقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020 والقوانين المعمول بها.",
      sections: [
        {
          heading: "1. البيانات اللي بنجمعها",
          bullets: [
            "تصفّح الموقع: مش محتاج حساب. المفضلة وقائمة المقارنة واختيار الوضع الفاتح أو الغامق بيتحفظوا على جهازك أنت بس. قوايمك نفسها مش بتوصلنا.",
            "إحصائيات الاستخدام: بنستخدم Vercel Web Analytics لقياس عدد الزيارات والصفحات الأكثر مشاهدة ونوع الجهاز والدولة. الخدمة دي مش بتستخدم ملفات تعريف الارتباط (cookies) ولا بتتعرف عليك شخصيًا.",
            "إحصائيات المشروعات: بنعدّ كام مرة مشروع اتشاف، واتضاف للمفضلة أو المقارنة، واتضغط على أرقام المطور. بنحفظ العدد اليومي بس لكل مشروع، من غير عنوان IP ولا cookies ولا أي حاجة تعرّفك، وبنعرض الأرقام دي للمطور وفريقنا. المتصفح بيفتكر في الجلسة دي إنه بعت العدّ عشان مايتحسبش مرتين.",
            "رسائل التواصل: لما تراسلنا بنحفظ اسمك وبريدك الإلكتروني أو رقم موبايلك ونص رسالتك، عشان نرد عليك.",
            "تنبيهات الأسعار: لما تطلب تنبيه لمشروع بنحفظ اسمك وبريدك الإلكتروني ورقم موبايلك لو كتبته، والمشروع اللي اخترته، عشان نبعتلك لما أسعاره أو خطط السداد تتغيّر. التنبيهات مش بتبدأ غير لما تأكد من رابط في بريدك، وكل رسالة فيها رابط لإيقافها، ولما توقفها بنمسح بياناتك. مش بنشارك البيانات دي مع المطورين.",
            "حسابات المطورين: اسم الشركة واسم المسؤول ورقم الموبايل والبريد الإلكتروني واسم المستخدم، وكلمة المرور محفوظة بشكل مشفّر لا يمكن قراءته، بالإضافة للبيانات والصور اللي المطور بيرفعها.",
            "بيانات تقنية للأمان: عنوان IP بيتسجّل مؤقتًا لحماية الموقع من محاولات الدخول المتكررة والرسائل المزعجة.",
          ],
        },
        {
          heading: "2. بنستخدم البيانات في إيه",
          bullets: [
            "تشغيل الموقع وتحسينه وفهم إزاي الزوار بيستخدموه.",
            "الرد على رسائلك وطلباتك وشكاويك.",
            "إدارة حسابات المطورين ومراجعة البيانات قبل نشرها، وإرسال الإشعارات المتعلقة بيها.",
            "حماية الموقع ومستخدميه من إساءة الاستخدام.",
          ],
          paragraphs: ["مش بنبيع بياناتك الشخصية لأي طرف، ومش بنستخدمها في إعلانات موجهة، ومش بنبعت بيانات الزوار للمطورين."],
        },
        {
          heading: "3. مين بيتعامل مع البيانات",
          paragraphs: ["بنستعين بمقدمي خدمات موثوقين لتشغيل الموقع، وكل واحد منهم بيتعامل مع البيانات بالقدر اللازم للخدمة دي بس:"],
          bullets: [
            "Vercel: استضافة الموقع وتخزين الصور وإحصائيات الاستخدام.",
            "Neon: قاعدة البيانات.",
            "Resend: إرسال رسائل البريد الإلكتروني.",
            "OpenFreeMap: خرائط الموقع (خادم الخرائط بيشوف عنوان IP بتاعك لما الخريطة تتحمّل).",
          ],
        },
        {
          heading: "4. مكان حفظ البيانات ومدته",
          paragraphs: [
            "البيانات محفوظة على خوادم مقدمي الخدمات المذكورين، وأغلبها في الاتحاد الأوروبي (فرانكفورت)، مع ضمانات حماية مناسبة. بنحتفظ برسائل التواصل لمدة أقصاها 24 شهر، وبيانات تنبيهات الأسعار لحد ما توقفها (والطلبات اللي ماتأكدتش بتتمسح بعد أسبوع)، وبيانات حسابات المطورين طول ما الحساب موجود، وبعد كده بنمسحها أو بنخليها مجهولة الهوية إلا لو القانون طلب غير كده.",
          ],
        },
        {
          heading: "5. حماية البيانات",
          paragraphs: [
            "كل الاتصال بالموقع مشفّر (HTTPS)، وكلمات المرور محفوظة بطريقة تشفير لا تسمح بقراءتها، والوصول للوحة التحكم محدود ومحمي، ومحاولات الدخول المتكررة الخاطئة بتتوقف تلقائيًا.",
          ],
        },
        {
          heading: "6. حقوقك",
          paragraphs: ["من حقك وفق القانون:"],
          bullets: [
            "تعرف البيانات اللي عندنا عنك وتطلب نسخة منها.",
            "تصحّح أي بيانات غلط أو تكمّلها.",
            "تطلب مسح بياناتك أو توقف معالجتها، في الحدود اللي يسمح بيها القانون.",
            "تعترض على معالجة بياناتك أو تسحب موافقتك في أي وقت.",
          ],
        },
        {
          heading: "7. الأطفال",
          paragraphs: ["الموقع موجّه للبالغين، ومش بنجمع بيانات عن قصد من أي حد أقل من 18 سنة."],
        },
        {
          heading: "8. بيانات العملاء في AqarArena Sales",
          paragraphs: [
            "AqarArena Sales أداة بنقدّمها لفرق مبيعات المطورين. لما سيلز يسجّل عميل، بنحفظ اسمه، وموبايله وإيميله لو اتكتبوا، ومرحلته مع السيلز، ومواعيد المتابعة، والملاحظات، والعروض والحجوزات والمقارنات اللي اتعملتله، وسجل باللي حصل معاه.",
            "البيانات دي ملك المطور، وAqarArena بتخزّنها بالنيابة عنه بس. بيشوفها السيلز اللي العميل مسجّل عنده وقادة فريق نفس المطور، والسيلز اللي عمل للعميل عرض أو حجز بيفضل شايف العرض أو الحجز ده حتى لو العميل اتنقل لزميل. ولو زميل في نفس الفريق سجّل نفس الرقم، بيعرف العميل مسجّل عند مين بس. محدش من فريق مطور تاني يقدر يشوفها. صفحة عرض السعر وملف الـ PDF بتاعه فيهم اسم العميل، وبيفتحهم أي حد معاه الرابط.",
            "ملفات الـ PDF بتاعة العروض بتتخزّن عند مزوّد الاستضافة (Vercel)، والعرض اللي السيلز بيبعته بالإيميل بيتبعت عن طريق مزوّد الإيميل (Resend)، والملف مرفق بيه لو موجود.",
            "مش بنشارك بيانات العملاء مع أي مطور تاني، ومش بنبيعها، ومش بنستخدمها في أي حاجة غير تشغيل الأداة للمطور ده.",
            "بنمسح بيانات العميل لو المطور طلب (قائد الفريق يقدر يمسح العميل من الأداة). المسح بيشيل ملف العميل كله، واسمه ورقمه وإيميله من كل عروض الأسعار والحجوزات المربوطة بملفه، ومن العروض القديمة اللي اتعملت قبل ملفات العملاء بنفس رقمه، أو بنفس إيميله لو مش عليها رقم مختلف عن رقمه أو رقم عميل تاني والإيميل مش بتاع حد من فريق المبيعات: العروض دي بتتلغي وبتبقى باسم «عميل محذوف»، وملفات الـ PDF المتخزّنة بتاعتها بتتمسح.",
            "المسح مش بيوصل لاسم السيلز كتبه بإيده كملاحظة على حجز مش مربوط بملف العميل (زي الحجوزات القديمة قبل ملفات العملاء)، ولا للعروض القديمة اللي مش عليها رقمه ولا إيميله أو اللي عليها إيميله مع رقم حد تاني، ولا للرسايل والإيميلات والملفات اللي اتبعتت للعميل قبل كده أو اتنزّلت أو صدّرها المطور: دي عند أصحابها، ومش في إيدينا نمسحها.",
            "لما حساب المطور يتقفل ويتمسح من AqarArena، بنمسح كل عملائه وملفاتهم وعروضهم، ومعاها ملفات الـ PDF بتاعتها، وحجوزاتهم ومقارناتهم.",
            "لو مسح ملف PDF فشل لسبب فني، الملف ممكن يفضل متخزّن على رابط عشوائي مش مربوط بأي عرض. والنسخ الاحتياطية وسجلات مزوّدي الخدمة (الاستضافة وقاعدة البيانات والإيميل) ممكن يفضل فيها نسخ من البيانات لفترة محدودة بعد المسح.",
            "لو إنت عميل وعايز تعرف بياناتك أو تمسحها، كلّم المطور اللي اتعاملت معاه، أو تواصل معانا وإحنا نوصّل طلبك.",
          ],
        },
        {
          heading: "9. التعديلات وطرق التواصل",
          paragraphs: [
            "ممكن نحدّث السياسة دي من وقت للتاني، وهيظهر تاريخ آخر تحديث في أول الصفحة. لأي سؤال أو طلب متعلق ببياناتك، تواصل معانا من صفحة تواصل معنا أو على البريد الإلكتروني الموضح فيها.",
          ],
        },
      ],
    },
    en: {
      title: "Privacy policy",
      description: "How AqarArena collects, uses and protects personal data, and your rights under Egypt's Personal Data Protection Law No. 151 of 2020.",
      intro:
        "Your privacy matters to us. This policy explains what data we collect when you use AqarArena, why, who handles it and your rights over it, in line with Egypt's Personal Data Protection Law No. 151 of 2020 and other applicable laws.",
      sections: [
        {
          heading: "1. What we collect",
          bullets: [
            "Browsing: no account is needed. Favorites, the compare list and your light/dark choice are stored on your own device only. The lists themselves never reach us.",
            "Usage statistics: we use Vercel Web Analytics to count visits, popular pages, device type and country. It uses no cookies and does not identify you personally.",
            "Project statistics: we count how often a project is viewed, added to favorites or a comparison, and has the developer's numbers clicked. Only a daily total per project is kept, with no IP address, cookie or anything that identifies you, and these totals are shown to the developer and our team. Your browser remembers for the session that it already sent a count, so nothing is counted twice.",
            "Contact messages: when you write to us we keep your name, email or mobile number and your message so we can reply.",
            "Price alerts: when you ask for alerts on a project we keep your name, email, your mobile number if you add it, and the project, so we can email you when its prices or payment plans change. Alerts only start after you confirm through a link in your email, every alert has a link to stop them, and stopping them deletes your details. We do not share these details with developers.",
            "Developer accounts: company name, contact person, mobile, email and username; the password is stored only as an irreversible hash; plus the data and photos the developer uploads.",
            "Technical data for security: IP addresses are kept briefly to protect the site from repeated sign-in attempts and spam.",
          ],
        },
        {
          heading: "2. How we use it",
          bullets: [
            "To run and improve the site and understand how visitors use it.",
            "To reply to your messages, requests and complaints.",
            "To manage developer accounts, review data before publication and send related notifications.",
            "To protect the site and its users from misuse.",
          ],
          paragraphs: ["We don't sell your personal data, we don't use it for targeted advertising, and we don't pass visitors' data to developers."],
        },
        {
          heading: "3. Who handles the data",
          paragraphs: ["We rely on trusted service providers to run the site; each handles data only as needed for its service:"],
          bullets: [
            "Vercel: hosting, image storage and usage statistics.",
            "Neon: the database.",
            "Resend: sending email.",
            "OpenFreeMap: the maps (the map server sees your IP address when a map loads).",
          ],
        },
        {
          heading: "4. Where and how long",
          paragraphs: [
            "Data is stored on these providers' servers, mostly in the European Union (Frankfurt), with appropriate safeguards. We keep contact messages for up to 24 months, price-alert details until you stop the alerts (unconfirmed sign-ups are deleted after a week), and developer account data for as long as the account exists, after which it is deleted or anonymised unless the law requires otherwise.",
          ],
        },
        {
          heading: "5. Security",
          paragraphs: [
            "All traffic to the site is encrypted (HTTPS), passwords are stored as irreversible hashes, access to the admin area is restricted and protected, and repeated wrong sign-in attempts are blocked automatically.",
          ],
        },
        {
          heading: "6. Your rights",
          paragraphs: ["Under the law you may:"],
          bullets: [
            "Know what data we hold about you and ask for a copy.",
            "Correct or complete inaccurate data.",
            "Ask us to erase your data or stop processing it, within the limits the law allows.",
            "Object to processing or withdraw your consent at any time.",
          ],
        },
        {
          heading: "7. Children",
          paragraphs: ["The site is meant for adults, and we do not knowingly collect data from anyone under 18."],
        },
        {
          heading: "8. Client data in AqarArena Sales",
          paragraphs: [
            "AqarArena Sales is a tool we provide to developers' sales teams. When a salesperson records a client, we store the client's name, their mobile number and email if given, their stage with the salesperson, follow-up times, notes, the offers, holds and comparisons made for them, and a log of what was done.",
            "This data belongs to the developer; AqarArena only stores it on the developer's behalf. It is seen by the salesperson the client is recorded with and by the team leads of the same developer, and a salesperson who made an offer or a hold for the client keeps seeing that offer or hold even if the client is handed to a colleague. If a colleague in the same team records the same number, they learn only whom the client is recorded with. No one from another developer's team can see it. The price offer's page and its PDF file carry the client's name, and anyone who has the link can open them.",
            "Offer PDF files are stored with our hosting provider (Vercel), and an offer a salesperson sends by email goes through our email provider (Resend), with the file attached when there is one.",
            "We never share client data with another developer, never sell it, and use it for nothing but running the tool for that developer.",
            "We delete a client's data when the developer asks (a team lead can delete a client in the tool). Deletion removes the client's whole file, and their name, mobile number and email from every price offer and hold linked to their file, and from older offers made before client files existed with the same mobile number, or with the same email unless they carry a number different from the client's or another client's number, or the email belongs to someone on the sales team: those offers are cancelled and renamed “Deleted client”, and their stored PDF files are deleted.",
            "Deletion does not reach a name a salesperson typed by hand as a note on a hold that is not linked to the client's file (such as older holds from before client files existed), nor older offers without the client's number or email or with their email and someone else's number, nor messages, emails and files already sent to the client, downloaded, or exported by the developer: those are with whoever holds them, and beyond our reach.",
            "When a developer's account is closed and deleted from AqarArena, we delete all of its clients and their files, offers (with their PDF files), holds and comparisons.",
            "If deleting a PDF file fails for a technical reason, the file may stay stored at a random address that no offer points to. Backups and service providers' logs (hosting, database and email) may keep copies of the data for a limited time after deletion.",
            "If you are a client and want to see or delete your data, contact the developer you dealt with, or contact us and we will pass your request on.",
          ],
        },
        {
          heading: "9. Changes and contact",
          paragraphs: [
            "We may update this policy from time to time; the date of the last update is shown at the top. For any question or request about your data, contact us through the Contact page or at the email address shown there.",
          ],
        },
      ],
    },
  },

  terms: {
    ar: {
      title: "شروط الاستخدام",
      description: "الشروط اللي بتحكم استخدام موقع AqarArena وبوابة المطورين.",
      intro: "استخدامك لموقع AqarArena معناه إنك موافق على الشروط دي. لو مش موافق عليها، من فضلك ماتستخدمش الموقع.",
      sections: [
        {
          heading: "1. طبيعة الخدمة",
          paragraphs: [
            "AqarArena منصة عرض ومقارنة لمشروعات المطورين العقاريين في مصر. إحنا مش وسيط عقاري ولا ممثل لأي مطور، ومش بنبيع أو نأجّر وحدات، ومش بنستقبل أي مدفوعات أو عرابين، ومش طرف في أي تعاقد بين المشتري والمطور.",
          ],
        },
        {
          heading: "2. دقة المعلومات",
          paragraphs: [
            "بنبذل مجهود كبير عشان البيانات تكون دقيقة ومحدّثة، وأغلبها بيقدّمه المطورين نفسهم وبيتراجع قبل النشر. ومع ذلك، الأسعار وأنظمة السداد والمساحات ومواعيد التسليم استرشادية وممكن تتغير من غير إشعار. لازم تتأكد من كل التفاصيل مع المطور مباشرة قبل أي قرار أو دفع.",
            "المعلومات المعروضة، ومنها مؤشر القيمة والحاسبة، لأغراض المعلومات فقط، ومش نصيحة استثمارية أو مالية أو قانونية.",
          ],
        },
        {
          heading: "3. استخدامك للموقع",
          bullets: [
            "تستخدم الموقع لأغراض مشروعة بس، ومن غير ما تأذي الموقع أو مستخدميه.",
            "ممنوع نسخ البيانات بشكل آلي أو جماعي (scraping) أو إعادة نشرها لأغراض تجارية من غير إذن مكتوب.",
            "ممنوع محاولة الدخول لأجزاء غير مصرح بيها، أو التأثير على عمل الموقع أو أمانه.",
          ],
        },
        {
          heading: "4. حسابات المطورين",
          bullets: [
            "المطور مسؤول عن صحة ودقة كل البيانات والصور والمستندات اللي بيرفعها، وعن تحديثها.",
            "المطور بيقرّ إن عنده حق نشر المحتوى اللي بيرفعه، وبيدّي AqarArena ترخيص غير حصري لعرضه على الموقع والترويج له.",
            "كل تعديل بيتراجع قبل النشر، ومن حقنا نرفض أو نعدّل أو نشيل أي محتوى مخالف أو غير دقيق.",
            "المطور مسؤول عن سرية اسم المستخدم وكلمة المرور وعن أي نشاط بيتم من حسابه.",
            "من حقنا نوقف أي حساب بيخالف الشروط دي.",
          ],
        },
        {
          heading: "5. AqarArena Sales وبيانات العملاء",
          bullets: [
            "المطور هو المسؤول عن بيانات العملاء اللي فريقه بيسجّلها في AqarArena Sales، وعن إن عنده أساس قانوني لجمعها وموافقة العملاء لما تكون لازمة. AqarArena بتخزّنها وتشغّلها بالنيابة عنه بس.",
            "البيانات دي بيشوفها فريق مبيعات نفس المطور بس، كل واحد حسب دوره، ومش بتتشارك مع مطورين تانيين ولا بتتباع.",
            "بنمسحها لو المطور طلب، أو لما حسابه يتقفل ويتمسح. مسح العميل بيشيل ملفه، واسمه ورقمه وإيميله من عروض الأسعار والحجوزات المربوطة بملفه، ومن العروض القديمة بنفس رقمه، أو بنفس إيميله لو مش عليها رقم حد تاني، والعروض دي بتتلغي. المسح مش بيوصل لاسم مكتوب بإيد كملاحظة على حجز مش مربوط بملف العميل، ولا لعرض قديم من غير رقمه أو إيميله، ولا للي اتبعت أو اتصدّر قبل كده. والنسخ الاحتياطية وسجلات مزوّدي الخدمة ممكن يفضل فيها نسخ لفترة محدودة. التفاصيل في سياسة الخصوصية.",
            "قائد الفريق بس يقدر يصدّر قايمة العملاء، والمطور مسؤول عن أي نسخة بيصدّرها وعن حمايتها ومسحها.",
          ],
        },
        {
          heading: "6. الملكية الفكرية",
          paragraphs: [
            "تصميم الموقع وشعاره ونصوصه وأدواته ملك AqarArena. أسماء المشروعات والمطورين وشعاراتهم وصورهم ملك أصحابها، ومعروضة بغرض التعريف والمقارنة فقط.",
          ],
        },
        {
          heading: "7. الروابط الخارجية",
          paragraphs: ["الموقع ممكن يحتوي على روابط لمواقع المطورين أو جهات تانية، وإحنا مش مسؤولين عن محتواها أو سياساتها."],
        },
        {
          heading: "8. حدود المسؤولية",
          paragraphs: [
            "الموقع مقدّم \"كما هو\". في الحدود اللي يسمح بيها القانون، AqarArena مش مسؤولة عن أي خسارة أو ضرر ناتج عن الاعتماد على المعلومات المعروضة أو عن أي تعامل بين المستخدم والمطور.",
          ],
        },
        {
          heading: "9. التعديلات والقانون المطبّق",
          paragraphs: [
            "ممكن نعدّل الشروط دي من وقت للتاني، واستمرارك في استخدام الموقع بعد التعديل معناه موافقتك عليه. الشروط دي بتخضع لقوانين جمهورية مصر العربية، وتختص محاكم القاهرة بأي نزاع بخصوصها.",
          ],
        },
      ],
    },
    en: {
      title: "Terms of use",
      description: "The terms that govern the use of the AqarArena website and developer portal.",
      intro: "By using AqarArena you agree to these terms. If you don't agree, please don't use the site.",
      sections: [
        {
          heading: "1. What the service is",
          paragraphs: [
            "AqarArena is a platform that shows and compares real-estate developer projects in Egypt. We are not a real-estate broker or any developer's agent; we don't sell or rent units, we don't take payments or deposits, and we are not a party to any contract between a buyer and a developer.",
          ],
        },
        {
          heading: "2. Accuracy of information",
          paragraphs: [
            "We work hard to keep the data accurate and up to date; most of it is supplied by the developers themselves and reviewed before publication. Even so, prices, payment plans, areas and delivery dates are indicative and may change without notice. Always confirm every detail directly with the developer before any decision or payment.",
            "The information shown, including the value index and the calculator, is for information only and is not investment, financial or legal advice.",
          ],
        },
        {
          heading: "3. Your use of the site",
          bullets: [
            "Use the site only for lawful purposes and without harming the site or its users.",
            "Automated or bulk copying of data (scraping) or republishing it commercially without written permission is not allowed.",
            "Do not try to access restricted areas or interfere with the site's operation or security.",
          ],
        },
        {
          heading: "4. Developer accounts",
          bullets: [
            "Developers are responsible for the accuracy of all data, photos and documents they upload, and for keeping them up to date.",
            "Developers confirm they have the right to publish what they upload and grant AqarArena a non-exclusive licence to display and promote it on the site.",
            "Every change is reviewed before publication; we may refuse, edit or remove inaccurate or non-compliant content.",
            "Developers are responsible for keeping their username and password confidential and for all activity on their account.",
            "We may suspend any account that breaches these terms.",
          ],
        },
        {
          heading: "5. AqarArena Sales and client data",
          bullets: [
            "The developer is responsible for the client data its team records in AqarArena Sales, and for having a lawful basis to collect it and the clients' consent where needed. AqarArena only stores and processes it on the developer's behalf.",
            "This data is seen only by the same developer's sales team, each according to their role. It is never shared with other developers and never sold.",
            "We delete it when the developer asks, or when its account is closed and deleted. Deleting a client removes their file, and their name, mobile number and email from the price offers and holds linked to their file, and from older offers with the same mobile number, or with the same email unless they carry someone else's number, and those offers are cancelled. It does not reach a name typed by hand as a note on a hold that is not linked to the client's file, an older offer without their number or email, nor anything already sent or exported. Backups and service providers' logs may keep copies for a limited time. The privacy policy has the details.",
            "Only a team lead can export the client list, and the developer is responsible for any copy it exports, for keeping it safe and for deleting it.",
          ],
        },
        {
          heading: "6. Intellectual property",
          paragraphs: [
            "The site's design, logo, text and tools belong to AqarArena. Project and developer names, logos and photos belong to their owners and are shown for identification and comparison only.",
          ],
        },
        {
          heading: "7. External links",
          paragraphs: ["The site may link to developers' websites or other parties; we are not responsible for their content or policies."],
        },
        {
          heading: "8. Limitation of liability",
          paragraphs: [
            "The site is provided \"as is\". To the extent permitted by law, AqarArena is not liable for any loss or damage arising from reliance on the information shown or from any dealings between a user and a developer.",
          ],
        },
        {
          heading: "9. Changes and governing law",
          paragraphs: [
            "We may change these terms from time to time; continuing to use the site after a change means you accept it. These terms are governed by the laws of the Arab Republic of Egypt, and the courts of Cairo have jurisdiction over any dispute about them.",
          ],
        },
      ],
    },
  },
};
