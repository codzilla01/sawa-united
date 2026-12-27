'use strict';
// Single source of truth for content structure: used for validation on the server
// and to build the admin forms (served through /api/admin/schema).

const COUNTRY_LABELS = { egypt: 'مصر', morocco: 'المغرب', saudi: 'السعودية', uae: 'الإمارات', kuwait: 'الكويت', turkey: 'تركيا', hungary: 'المجر' };
const opts = (labels, keys) => (keys || Object.keys(labels)).map(v => ({ v, l: labels[v] }));
const COUNTRIES = opts(COUNTRY_LABELS);
const PROP_COUNTRIES = opts(COUNTRY_LABELS, ['egypt', 'morocco']);

const f = (type, key, label, o = {}) => ({ type, key, label, ...o });
const PUBLISHED = f('bool', 'published', 'منشور على الموقع', { default: true });
const SORT = f('number', 'sort', 'الترتيب (الأصغر يظهر أولاً)', { default: 0, integer: true, allowNegative: true });

const ENTITIES = {
  car: {
    label: 'سيارة', plural: 'السيارات', section: 'cars',
    list: ['name', 'brand', 'status', 'price_daily'],
    fields: [
      f('ml', 'name', 'اسم السيارة', { required: true, max: 120 }),
      f('text', 'brand', 'الماركة', { max: 60 }), f('text', 'model', 'الموديل', { max: 60 }),
      f('number', 'year', 'سنة الصنع', { integer: true, min: 1980, max: 2100 }),
      f('number', 'seats', 'عدد المقاعد', { integer: true, max: 100 }),
      f('select', 'transmission', 'ناقل الحركة', { options: opts({ automatic: 'أوتوماتيك', manual: 'يدوي' }) }),
      f('select', 'fuel', 'نوع الوقود', { options: opts({ petrol: 'بنزين', diesel: 'ديزل', hybrid: 'هجين', electric: 'كهرباء' }) }),
      f('mltext', 'specs', 'المواصفات (سطر لكل ميزة)'),
      f('mltext', 'description', 'وصف إضافي'),
      f('number', 'price_daily', 'السعر اليومي'), f('number', 'price_weekly', 'السعر الأسبوعي (اختياري)'), f('number', 'price_monthly', 'السعر الشهري (اختياري)'),
      f('text', 'currency', 'العملة (مثال: EGP, USD, MAD)', { max: 8 }),
      f('select', 'country', 'الدولة', { options: COUNTRIES }),
      f('ml', 'city', 'المدينة', { max: 80 }), f('ml', 'pickup', 'موقع الاستلام', { max: 200 }),
      f('select', 'status', 'حالة التوفر', { options: opts({ available: 'متاحة', unavailable: 'غير متاحة' }), default: 'available', required: true }),
      f('images', 'images', 'صور السيارة (الأولى هي الرئيسية)'),
      f('bool', 'featured', 'عرضها في الصفحة الرئيسية', { default: false }), PUBLISHED, SORT]
  },
  property: {
    label: 'عقار', plural: 'العقارات', section: 'realestate',
    list: ['title', 'ptype', 'country', 'status', 'price'],
    fields: [
      f('ml', 'title', 'اسم العقار', { required: true, max: 160 }),
      f('select', 'ptype', 'نوع العقار', { required: true, options: opts({ land_sale: 'أرض للبيع', apartment_sale: 'شقة تمليك', apartment_rent: 'شقة للإيجار', under_construction: 'تحت الإنشاء للبيع' }) }),
      f('select', 'country', 'الدولة', { required: true, options: PROP_COUNTRIES }),
      f('ml', 'city', 'المدينة', { max: 80 }), f('ml', 'district', 'المنطقة', { max: 80 }),
      f('number', 'size', 'المساحة (م²)'), f('number', 'price', 'السعر'),
      f('text', 'currency', 'العملة', { max: 8 }),
      f('number', 'bedrooms', 'عدد الغرف', { integer: true }), f('number', 'bathrooms', 'عدد الحمامات', { integer: true }),
      f('mltext', 'description', 'الوصف'), f('mltext', 'details', 'معلومات إضافية (سطر لكل بند)'),
      f('select', 'status', 'حالة التوفر', { required: true, default: 'available', options: opts({ available: 'متاح', sold: 'تم البيع', rented: 'مؤجر', unavailable: 'غير متاح' }) }),
      f('images', 'images', 'معرض الصور'), f('videos', 'videos', 'فيديوهات العقار (MP4 / WebM، حتى 50MB للفيديو)', { max: 6 }), PUBLISHED, SORT]
  },
  category: {
    label: 'تصنيف', plural: 'المواد الغذائية', section: 'grains',
    list: ['name'],
    fields: [f('ml', 'name', 'اسم التصنيف', { required: true, max: 100 }), f('images', 'images', 'صورة (اختياري)', { max: 1 }), PUBLISHED, SORT]
  },
  product: {
    label: 'منتج', plural: 'منتجات المواد الغذائية', section: 'grains',
    list: ['name', 'category_id', 'origin'],
    fields: [
      f('ml', 'name', 'اسم المنتج', { required: true, max: 120 }),
      f('ref', 'category_id', 'التصنيف', { ref: 'category' }),
      f('mltext', 'description', 'وصف مختصر'),
      f('ml', 'origin', 'بلد المنشأ', { max: 80 }),
      f('mltext', 'specs', 'المواصفات (سطر لكل بند)'),
      f('ml', 'packaging', 'التعبئة', { max: 200 }),
      f('text', 'quantity', 'الكمية المتاحة (اختياري)', { max: 100 }),
      f('images', 'images', 'صور عالية الدقة (خلفية بيضاء)'), PUBLISHED, SORT]
  },
  route: {
    label: 'مسار تجاري', plural: 'المسارات التجارية', section: 'routes',
    list: ['section', 'title'],
    fields: [
      f('select', 'section', 'القسم', { required: true, options: opts({ grains: 'المواد الغذائية', petroleum: 'خدمات البترول' }) }),
      f('ml', 'title', 'عنوان المسار (مثال: تصدير من مصر إلى الكويت)', { required: true, max: 200 }),
      f('select', 'from', 'من دولة', { options: COUNTRIES }), f('select', 'to', 'إلى دولة', { options: COUNTRIES }),
      f('mltext', 'description', 'الوصف التسويقي'),
      f('ref', 'product_id', 'ربط بمنتج (اختياري، للحبوب)', { ref: 'product' }),
      f('ref', 'service_id', 'ربط بخدمة (اختياري، للبترول)', { ref: 'petservice' }),
      PUBLISHED, SORT]
  },
  petservice: {
    label: 'خدمة بترول', plural: 'خدمات نقل البترول', section: 'petroleum',
    list: ['name'],
    fields: [
      f('ml', 'name', 'اسم الخدمة', { required: true, max: 160 }),
      f('mltext', 'description', 'وصف الخدمة'),
      f('mltext', 'derivatives', 'المشتقات البترولية (سطر لكل نوع)'),
      f('mltext', 'coverage', 'الدول ومناطق التغطية (سطر لكل بند)'),
      f('mltext', 'logistics', 'تفاصيل الخدمات اللوجستية'),
      f('mltext', 'marketing', 'شرح / عبارات تسويقية'),
      f('images', 'images', 'صور توضيحية'), PUBLISHED, SORT]
  },
  faq: {
    label: 'سؤال', plural: 'الأسئلة الشائعة', section: 'faq',
    list: ['question'],
    fields: [
      f('ml', 'question', 'السؤال', { required: true, max: 240 }),
      f('mltext', 'answer', 'الجواب', { required: true }),
      PUBLISHED, SORT]
  },
  blocked: {
    label: 'فترة حجز', plural: 'فترات الحجز (عدم التوفر)', section: 'cars',
    list: ['car_id', 'start', 'end', 'note'],
    fields: [
      f('ref', 'car_id', 'السيارة', { ref: 'car', required: true }),
      f('date', 'start', 'من تاريخ', { required: true }), f('date', 'end', 'إلى تاريخ', { required: true }),
      f('text', 'note', 'ملاحظة داخلية', { max: 200 })]
  }
};

const SETTINGS_FIELDS = [
  f('ml', 'company_name', 'اسم الشركة', { required: true, max: 100, group: 'بيانات الشركة' }),
  f('ml', 'tagline', 'العبارة التعريفية القصيرة (الصفحة الرئيسية)', { max: 200, group: 'الصفحة الرئيسية' }),
  f('ml', 'seo_description', 'وصف الموقع لمحركات البحث', { max: 300, group: 'الصفحة الرئيسية' }),
  f('mltext', 'presence_text', 'نص الانتشار الدولي (اختياري)', { group: 'الصفحة الرئيسية' }),
  f('order', 'home_order', 'ترتيب الأقسام في الصفحة الرئيسية', { options: opts({ cars: 'تأجير السيارات', realestate: 'العقارات', grains: 'المواد الغذائية', petroleum: 'نقل البترول' }), group: 'الصفحة الرئيسية' }),
  f('ml', 'card_title_cars', 'بطاقة تأجير السيارات: العنوان (اتركه فارغاً للنص الأصلي)', { max: 80, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_text_cars', 'بطاقة تأجير السيارات: الوصف', { max: 200, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_btn_cars', 'بطاقة تأجير السيارات: نص الزر', { max: 60, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_title_realestate', 'بطاقة العقارات: العنوان (اتركه فارغاً للنص الأصلي)', { max: 80, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_text_realestate', 'بطاقة العقارات: الوصف', { max: 200, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_btn_realestate', 'بطاقة العقارات: نص الزر', { max: 60, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_title_grains', 'بطاقة المواد الغذائية: العنوان (اتركه فارغاً للنص الأصلي)', { max: 80, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_text_grains', 'بطاقة المواد الغذائية: الوصف', { max: 200, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_btn_grains', 'بطاقة المواد الغذائية: نص الزر', { max: 60, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_title_petroleum', 'بطاقة نقل البترول: العنوان (اتركه فارغاً للنص الأصلي)', { max: 80, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_text_petroleum', 'بطاقة نقل البترول: الوصف', { max: 200, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('ml', 'card_btn_petroleum', 'بطاقة نقل البترول: نص الزر', { max: 60, group: 'نصوص بطاقات الأقسام (الشاشة الرئيسية)' }),
  f('select', 'font_head', 'خط العناوين', { options: opts({ 'Cairo': 'Cairo', 'Tajawal': 'Tajawal', 'Almarai': 'Almarai', 'Noto Kufi Arabic': 'Noto Kufi Arabic', 'Readex Pro': 'Readex Pro', 'Changa': 'Changa', 'El Messiri': 'El Messiri', 'Amiri': 'Amiri' }), empty: 'الخط الأصلي (IBM Plex)', group: 'خطوط الموقع' }),
  f('select', 'font_body', 'خط النصوص والأزرار', { options: opts({ 'Cairo': 'Cairo', 'Tajawal': 'Tajawal', 'Almarai': 'Almarai', 'Noto Kufi Arabic': 'Noto Kufi Arabic', 'Readex Pro': 'Readex Pro', 'Changa': 'Changa', 'El Messiri': 'El Messiri', 'Amiri': 'Amiri' }), empty: 'الخط الأصلي (IBM Plex)', group: 'خطوط الموقع' }),
  f('image', 'logo', 'الشعار', { group: 'الهوية والصور' }),
  f('image', 'hero_image', 'صورة الغلاف (الصفحة الرئيسية)', { group: 'الهوية والصور' }),
  f('video', 'hero_video', 'فيديو الصفحة الرئيسية (MP4 / WebM، يظهر بجانب العبارة التعريفية)', { group: 'الهوية والصور' }),
  f('video', 'realestate_video', 'فيديو مشروع الشركة الرئيسي (أعلى صفحة العقارات)', { group: 'الهوية والصور' }),
  f('image', 'img_cars', 'صورة بطاقة تأجير السيارات', { group: 'الهوية والصور' }),
  f('image', 'img_realestate', 'صورة بطاقة العقارات', { group: 'الهوية والصور' }),
  f('image', 'img_grains', 'صورة بطاقة المواد الغذائية', { group: 'الهوية والصور' }),
  f('image', 'img_petroleum', 'صورة بطاقة نقل البترول', { group: 'الهوية والصور' }),
  f('url', 'whatsapp_url', 'رابط واتساب الرسمي (يُستخدم في جميع الأزرار)', { required: true, group: 'التواصل' }),
  f('text', 'phone', 'رقم الشركة', { max: 40, group: 'التواصل' }),
  f('text', 'phone2', 'رقم إضافي (اختياري)', { max: 40, group: 'التواصل' }),
  f('text', 'email', 'البريد الإلكتروني (اختياري)', { max: 120, group: 'التواصل' }),
  f('ml', 'hq', 'المقر الرئيسي', { max: 200, group: 'بيانات الشركة' }),
  f('mltext', 'countries', 'الدول والأسواق (سطر لكل دولة)', { group: 'بيانات الشركة' }),
  f('url', 'social_facebook', 'Facebook', { group: 'التواصل الاجتماعي' }),
  f('url', 'social_instagram', 'Instagram', { group: 'التواصل الاجتماعي' }),
  f('url', 'social_linkedin', 'LinkedIn', { group: 'التواصل الاجتماعي' }),
  f('url', 'social_x', 'X (Twitter)', { group: 'التواصل الاجتماعي' }),
  f('url', 'social_youtube', 'YouTube', { group: 'التواصل الاجتماعي' }),
  f('url', 'social_tiktok', 'TikTok', { group: 'التواصل الاجتماعي' })
];

const UPLOAD_RE = /^\/uploads\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|gif)$/;
const VIDEO_RE = /^\/uploads\/[A-Za-z0-9_-]{8,64}\.(mp4|webm)$/;
const ML_LANGS = ['ar', 'en', 'fr'];
const isEmpty = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const str = (v, max) => String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, max);

function cleanValue(fd, v, errors) {
  switch (fd.type) {
    case 'text': return str(v, fd.max || 300);
    case 'url': {
      const s = str(v, 500);
      if (s && !/^https?:\/\//i.test(s)) errors.push(`${fd.label}: يجب أن يبدأ الرابط بـ http:// أو https://`);
      return s;
    }
    case 'ml': case 'mltext': {
      const out = {}; const max = fd.type === 'ml' ? (fd.max || 300) : (fd.max || 8000);
      for (const l of ML_LANGS) out[l] = str(v && typeof v === 'object' ? v[l] : '', max);
      return out;
    }
    case 'number': {
      if (v === '' || v == null) return null;
      const n = Number(v);
      if (!Number.isFinite(n)) { errors.push(`${fd.label}: رقم غير صالح`); return null; }
      if (n < (fd.allowNegative ? -1e9 : (fd.min ?? 0))) errors.push(`${fd.label}: قيمة صغيرة جداً`);
      if (fd.max != null && n > fd.max) errors.push(`${fd.label}: قيمة كبيرة جداً`);
      return fd.integer ? Math.round(n) : Math.round(n * 100) / 100;
    }
    case 'select': {
      const s = str(v, 60);
      if (s && !fd.options.some(o => o.v === s)) { errors.push(`${fd.label}: قيمة غير مسموحة`); return ''; }
      return s;
    }
    case 'bool': return v === true || v === 'true' || v === 1;
    case 'date': {
      const s = str(v, 10);
      if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) { errors.push(`${fd.label}: تاريخ غير صالح`); return ''; }
      return s;
    }
    case 'ref': { const n = parseInt(v, 10); return Number.isInteger(n) && n > 0 ? n : null; }
    case 'image': { const s = str(v, 200); if (s && !UPLOAD_RE.test(s) && !s.startsWith('/assets/')) { errors.push(`${fd.label}: صورة غير صالحة`); return ''; } return s; }
    case 'video': { const s = str(v, 200); if (s && !VIDEO_RE.test(s)) { errors.push(`${fd.label}: فيديو غير صالح`); return ''; } return s; }
    case 'images': {
      const arr = Array.isArray(v) ? v : [];
      const out = arr.filter(x => typeof x === 'string' && UPLOAD_RE.test(x)).slice(0, fd.max || 30);
      return out;
    }
    case 'videos': return (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && VIDEO_RE.test(x)).slice(0, fd.max || 6);
    case 'order': {
      const all = fd.options.map(o => o.v);
      const arr = (Array.isArray(v) ? v : []).filter(x => all.includes(x));
      return [...new Set([...arr, ...all])];
    }
    default: return null;
  }
}

// Returns { data, errors }. Only fields defined in the schema are kept.
function clean(fields, input) {
  const errors = []; const data = {};
  input = input && typeof input === 'object' ? input : {};
  for (const fd of fields) {
    let v = input[fd.key];
    if (v === undefined && fd.default !== undefined) v = fd.default;
    const c = cleanValue(fd, v, errors);
    if (fd.required) {
      const empty = (fd.type === 'ml' || fd.type === 'mltext') ? !ML_LANGS.some(l => c[l]) : isEmpty(c);
      if (empty) errors.push(`${fd.label}: حقل مطلوب`);
    }
    data[fd.key] = c;
  }
  return { data, errors };
}

const t3 = (ar, en, fr) => ({ ar, en, fr });
const DEFAULT_SETTINGS = {
  company_name: t3('سوا يونايتد', 'SAWA UNITED', 'SAWA UNITED'),
  tagline: t3('شركة دولية متعددة الأنشطة: سيارات وعقارات وحبوب وطاقة', 'An international multi-activity company: cars, real estate, grains and energy', 'Une entreprise internationale multi-activités : voitures, immobilier, céréales et énergie'),
  seo_description: t3('سوا يونايتد: تأجير السيارات، العقارات في مصر والمغرب، استيراد وتصدير الحبوب والبقوليات، ونقل البترول ومشتقاته.', 'SAWA UNITED: car rental, real estate in Egypt and Morocco, grains & pulses import/export, and petroleum transportation.', 'SAWA UNITED : location de voitures, immobilier en Égypte et au Maroc, import/export de céréales et légumineuses, transport de pétrole.'),
  presence_text: t3('', '', ''),
  home_order: ['cars', 'realestate', 'grains', 'petroleum'],
  card_title_cars: t3('', '', ''), card_text_cars: t3('', '', ''), card_btn_cars: t3('', '', ''),
  card_title_realestate: t3('', '', ''), card_text_realestate: t3('', '', ''), card_btn_realestate: t3('', '', ''),
  card_title_grains: t3('', '', ''), card_text_grains: t3('', '', ''), card_btn_grains: t3('', '', ''),
  card_title_petroleum: t3('', '', ''), card_text_petroleum: t3('', '', ''), card_btn_petroleum: t3('', '', ''),
  font_head: '', font_body: '',
  logo: '', hero_image: '', hero_video: '', realestate_video: '', img_cars: '', img_realestate: '', img_grains: '', img_petroleum: '',
  whatsapp_url: 'https://wa.me/201011225592',
  phone: '01011225592', phone2: '01042844428', email: '',
  hq: t3('مدينة الشيخ زايد، مصر', 'Sheikh Zayed City, Egypt', 'Cité Sheikh Zayed, Égypte'),
  countries: t3('مصر\nالمغرب\nالسعودية\nالإمارات\nالكويت\nتركيا\nالمجر', 'Egypt\nMorocco\nSaudi Arabia\nUnited Arab Emirates\nKuwait\nTurkey\nHungary', 'Égypte\nMaroc\nArabie saoudite\nÉmirats arabes unis\nKoweït\nTurquie\nHongrie'),
  social_facebook: '', social_instagram: '', social_linkedin: '', social_x: '', social_youtube: '', social_tiktok: ''
};

module.exports = { ENTITIES, SETTINGS_FIELDS, DEFAULT_SETTINGS, clean, UPLOAD_RE, COUNTRY_LABELS };
