// Every word of the page, in English and Arabic.

import type { ToolStatus } from 'ngx-aiconnect';
import type { RefusalCode } from './model';
import type { WalletFailureCode } from '@tensorpass/aiconnect';

export type Plurals = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export interface Words {
  title: string;
  brand: string;
  otherLanguage: string;
  heading: string;
  intro: string;
  days: string;
  today: string;
  loading: string;
  loadFailed: string;
  tryAgain: string;
  noSailings: string;
  found: string;
  seats: Plurals;
  seatsLeft: Plurals;
  full: string;
  perSeat: string;
  howMany: string;
  fewer: string;
  more: string;
  book: (total: string) => string;
  booking: string;
  payOnBoard: string;
  close: string;
  tickets: string;
  noTickets: string;
  cancel: string;
  cancelSure: string;
  cancelYes: string;
  cancelNo: string;
  booked: (ref: string) => string;
  cancelled: (ref: string) => string;
  onBoat: string;
  chatTitle: string;
  chatOpen: string;
  chatWaiting: string;
  chatIntro: string;
  examples: string[];
  needsAi: string;
  // What the scripted example says.
  example: {
    watch: string; source: string; end: string; question: string; looking: string; nothing: string;
    offer: (route: string, day: string, time: string) => string; booked: string; declined: string; failed: string;
  };
  placeholder: string;
  question: string;
  send: string;
  stop: string;
  newChat: string;
  thinking: string;
  answeredBy: (name: string) => string;
  freeLeft: (left: number | null) => string;
  disconnect: string;
  connectTitle: string;
  connectWhy: string;
  connect: string;
  connecting: string;
  addWallet: string;
  walletAdded: string;
  openApp: string;
  appBlocked: string;
  openSafari: string;
  openWallet: string;
  signInWith: (name: string) => string;
  signingIn: (name: string) => string;
  signInFailed: string;
  checking: string;
  approveBook: string;
  approveCancel: string;
  approve: string;
  decline: string;
  total: string;
  unknownSailing: string;
  unknownBooking: string;
  tooManySeats: string;
  reference: string;
  toolNames: Record<string, string>;
  toolStatus: Partial<Record<ToolStatus, string>>;
  toolDone: string;
  stopped: string;
  failures: Partial<Record<WalletFailureCode, string>>;
  refusals: Record<RefusalCode, string>;
  failed: string;
  guarded: string;
  demo: string;
}

export const EN: Words = {
  title: 'Shiraa, felucca sailings in Aswan',
  brand: 'Shiraa',
  otherLanguage: 'العربية',
  heading: 'The week on the river',
  intro: 'Three wooden feluccas, no engines. Pick a sail to see it, or tell the assistant what kind of day you want.',
  days: 'Day',
  today: 'Today',
  loading: 'Loading the sailings…',
  loadFailed: 'The sailings could not be loaded.',
  tryAgain: 'Try again',
  noSailings: 'The boats are home for the day. Pick another day above.',
  found: 'Found for you',
  seats: { one: '{n} seat', other: '{n} seats' },
  seatsLeft: { one: '{n} seat left', other: '{n} seats left' },
  full: 'Full',
  perSeat: 'per seat',
  howMany: 'Seats',
  fewer: 'One seat fewer',
  more: 'One seat more',
  book: (total) => `Book for ${total}`,
  booking: 'Booking…',
  payOnBoard: 'You pay on the boat, in cash or by card.',
  close: 'Close',
  tickets: 'Your bookings',
  noTickets: 'Nothing booked yet. Your bookings will be here, whether you make them or the assistant does.',
  cancel: 'Cancel booking',
  cancelSure: 'Cancel it for good?',
  cancelYes: 'Yes, cancel',
  cancelNo: 'Keep it',
  booked: (ref) => `Booked. Your reference is ${ref}.`,
  cancelled: (ref) => `Booking ${ref} is cancelled.`,
  onBoat: 'on',
  chatTitle: 'Ask about a sailing',
  chatOpen: 'Ask the assistant',
  chatWaiting: 'Waiting for your approval',
  chatIntro: 'It reads the same timetable as you. It asks before it books or cancels anything.',
  examples: ['Something quiet at sunset for two', 'What leaves early tomorrow?', 'The cheapest trip with four seats'],
  needsAi: 'It answers with your own AI account, which you connect when you ask. None at hand?',
  example: {
    watch: 'Watch a scripted example',
    source: 'A scripted example. No AI is answering.',
    end: 'End the example',
    question: 'A sunset for two, and book it please',
    looking: 'Let me look at the evenings.',
    nothing: 'No boat has two seats at sunset this week.',
    offer: (route, day, time) => `**${route}** on ${day} at ${time} has room for two. Approve the card and the seats are yours.`,
    booked: 'Done. The script wrote these words, but the booking is real on this page, and you can cancel it under Your bookings.',
    declined: 'All right, nothing is booked. The assistant cannot book without your approval.',
    failed: 'The seats could not be booked this time.',
  },
  placeholder: 'What kind of day do you want?',
  question: 'Your question',
  send: 'Ask',
  stop: 'Stop',
  newChat: 'New chat',
  thinking: 'Thinking…',
  answeredBy: (name) => `Answers come from your ${name}`,
  freeLeft: (left) => (left === null ? 'Free answers by TensorPass' : `Free answers left: ${left}`),
  disconnect: 'Disconnect',
  connectTitle: 'Connect your AI to get the answer',
  connectWhy: 'The assistant runs on your own AI account. This site never sees your password or key.',
  connect: 'Connect your AI',
  connecting: 'Approve this site in the AI Wallet window.',
  addWallet: 'Add AI Wallet',
  walletAdded: 'I added it, reload',
  openApp: 'Use the TensorPass app',
  appBlocked: 'Your browser blocks this site from reaching the app. Allow it in the site settings, then try again.',
  openSafari: 'Continue in Safari',
  openWallet: 'Open in AI Wallet',
  signInWith: (name) => `Sign in with ${name}`,
  signingIn: (name) => `Finish signing in to ${name} in its window.`,
  signInFailed: 'The sign in did not go through. You can try again.',
  checking: 'Looking for your AI…',
  approveBook: 'Book this sailing?',
  approveCancel: 'Cancel this booking?',
  approve: 'Approve',
  decline: 'Decline',
  total: 'Total',
  unknownSailing: 'This sailing is not on the timetable, so there is nothing to approve.',
  unknownBooking: 'You have no such booking, so there is nothing to cancel.',
  tooManySeats: 'This sailing does not have that many seats left.',
  reference: 'Reference',
  toolNames: {
    search_sailings: 'Looked at the timetable',
    list_bookings: 'Looked at your bookings',
    book_sailing: 'Booking',
    cancel_booking: 'Cancellation',
  },
  toolStatus: {
    waiting: 'waiting for you', running: 'working', failed: 'did not go through', declined: 'you declined',
    expired: 'not answered', blocked: 'blocked', unsettled: 'outcome unknown, check your bookings',
  },
  toolDone: 'done',
  stopped: 'You stopped this answer.',
  failures: {
    free_used: 'You used the free answers on this site. Sign in to keep asking.',
    free_busy: 'The free answers are paused for today. Sign in to keep asking.',
    free_refused: 'Free answers are not available here. Sign in to keep asking.',
    free_week_used: 'You used this week\'s free answers. Pick a TensorPass plan to keep asking.',
    account_signed_out: 'Your AI account signed you out. Connect it again.',
    account_no_credit: 'Your AI account has no credit left.',
    account_limit: 'Your AI account reached its limit for now. Try again later.',
    conversation_too_long: 'This chat is too long for your AI. Start a new one.',
    provider_down: 'Your AI is not answering right now. Try again in a moment.',
    provider_unreachable: 'Your AI could not be reached. Check your connection, then try again.',
    answer_interrupted: 'The answer stopped before the end. Try again.',
    site_declined: 'You declined this site in AI Wallet. Connect again to approve it.',
    wallet_window_closed: 'The AI Wallet window closed before the end. Connect again to finish.',
    wallet_locked: 'AI Wallet is locked. Unlock it, then try again.',
    no_account: 'AI Wallet has no AI account yet. Add one, then try again.',
    site_tools_failed: 'The timetable is not responding. Try again in a moment.',
  },
  refusals: {
    sailing_gone: 'This sailing has already left. Pick another one.',
    seats_gone: 'There are not that many seats left on this sailing.',
    booking_limit: 'You can hold 8 bookings at most. Cancel one first.',
    booking_gone: 'This booking no longer exists.',
  },
  failed: 'Your AI could not answer. Try again in a moment.',
  guarded: 'I can only help with sailings and your bookings here.',
  demo: 'Shiraa is a made-up company. It shows AI Connect in an Angular app, and no boat will be waiting.',
};

export const AR: Words = {
  title: 'شراع، رحلات فلوكة في أسوان',
  brand: 'شراع',
  otherLanguage: 'English',
  heading: 'أسبوع على النيل',
  intro: 'ثلاث فلايك خشبية بلا محركات. اختر شراعًا لترى رحلته، أو قل للمساعد أي يوم تتمنى.',
  days: 'اليوم',
  today: 'اليوم',
  loading: 'جارٍ تحميل الرحلات…',
  loadFailed: 'تعذر تحميل الرحلات.',
  tryAgain: 'حاول مرة أخرى',
  noSailings: 'عادت المراكب لهذا اليوم. اختر يومًا آخر من الأعلى.',
  found: 'وجدناها لك',
  seats: {
    zero: 'لا مقاعد', one: 'مقعد واحد', two: 'مقعدان', few: '{n} مقاعد', many: '{n} مقعدًا', other: '{n} مقعد',
  },
  seatsLeft: {
    zero: 'لا مقاعد متاحة', one: 'مقعد واحد متاح', two: 'مقعدان متاحان', few: '{n} مقاعد متاحة', many: '{n} مقعدًا متاحًا',
    other: '{n} مقعد متاح',
  },
  full: 'مكتملة',
  perSeat: 'للمقعد',
  howMany: 'المقاعد',
  fewer: 'مقعد أقل',
  more: 'مقعد إضافي',
  book: (total) => `احجز مقابل ${total}`,
  booking: 'جارٍ الحجز…',
  payOnBoard: 'الدفع على المركب، نقدًا أو بالبطاقة.',
  close: 'إغلاق',
  tickets: 'حجوزاتك',
  noTickets: 'لا حجوزات بعد. ستظهر حجوزاتك هنا، سواء حجزت بنفسك أو حجز المساعد لك.',
  cancel: 'إلغاء الحجز',
  cancelSure: 'إلغاء نهائي؟',
  cancelYes: 'نعم، ألغِه',
  cancelNo: 'أبقِه',
  booked: (ref) => `تم الحجز. رقم حجزك ${ref}.`,
  cancelled: (ref) => `أُلغي الحجز ${ref}.`,
  onBoat: 'على',
  chatTitle: 'اسأل عن رحلة',
  chatOpen: 'اسأل المساعد',
  chatWaiting: 'في انتظار موافقتك',
  chatIntro: 'يقرأ جدول الرحلات نفسه الذي تراه، ويستأذنك قبل أي حجز أو إلغاء.',
  examples: ['رحلة هادئة وقت الغروب لشخصين', 'ما أول رحلة غدًا؟', 'أرخص رحلة فيها أربعة مقاعد'],
  needsAi: 'يجيب من حسابك أنت على أحد تطبيقات الذكاء الاصطناعي، وتربطه عندما تسأل. لا حساب لديك الآن؟',
  example: {
    watch: 'شاهد مثالًا مكتوبًا مسبقًا',
    source: 'مثال مكتوب مسبقًا. لا يجيب هنا أي ذكاء اصطناعي.',
    end: 'إنهاء المثال',
    question: 'رحلة غروب لشخصين، واحجزها من فضلك',
    looking: 'سأنظر في رحلات المساء.',
    nothing: 'لا مركب فيه مقعدان وقت الغروب هذا الأسبوع.',
    offer: (route, day, time) => `في رحلة **${route}** يوم ${day} الساعة ${time} مكان لشخصين. وافق على البطاقة ليتم الحجز.`,
    booked: 'تم الحجز. هذا الكلام مكتوب مسبقًا، لكن الحجز حقيقي في هذه الصفحة، ويمكنك إلغاؤه من حجوزاتك.',
    declined: 'حسنًا، لم يُحجز شيء. لا يستطيع المساعد الحجز بلا موافقتك.',
    failed: 'تعذر الحجز هذه المرة.',
  },
  placeholder: 'أي يوم تتمنى؟',
  question: 'سؤالك',
  send: 'اسأل',
  stop: 'إيقاف',
  newChat: 'محادثة جديدة',
  thinking: 'يفكر…',
  answeredBy: (name) => `الإجابات من حسابك على ${name}`,
  freeLeft: (left) => (left === null ? 'إجابات مجانية من TensorPass' : `الإجابات المجانية المتبقية: ${left}`),
  disconnect: 'قطع الاتصال',
  connectTitle: 'اربط ذكاءك الاصطناعي لتصلك الإجابة',
  connectWhy: 'يعمل المساعد على حسابك أنت. لا يرى هذا الموقع كلمة مرورك ولا مفتاحك.',
  connect: 'اربط حسابك',
  connecting: 'وافق على هذا الموقع في نافذة AI Wallet.',
  addWallet: 'أضف AI Wallet',
  walletAdded: 'أضفتها، أعد التحميل',
  openApp: 'استخدم تطبيق TensorPass',
  appBlocked: 'يمنع متصفحك هذا الموقع من الوصول إلى التطبيق. اسمح به في إعدادات الموقع ثم حاول مرة أخرى.',
  openSafari: 'أكمل في Safari',
  openWallet: 'افتح في AI Wallet',
  signInWith: (name) => `سجّل الدخول عبر ${name}`,
  signingIn: (name) => `أكمل تسجيل الدخول إلى ${name} في نافذته.`,
  signInFailed: 'لم يكتمل تسجيل الدخول. يمكنك المحاولة مرة أخرى.',
  checking: 'نبحث عن حسابك…',
  approveBook: 'هل نحجز هذه الرحلة؟',
  approveCancel: 'هل نلغي هذا الحجز؟',
  approve: 'موافق',
  decline: 'رفض',
  total: 'الإجمالي',
  unknownSailing: 'هذه الرحلة ليست في الجدول، فلا شيء للموافقة عليه.',
  unknownBooking: 'لا يوجد لديك هذا الحجز، فلا شيء لإلغائه.',
  tooManySeats: 'لا يوجد في هذه الرحلة هذا العدد من المقاعد.',
  reference: 'رقم الحجز',
  toolNames: {
    search_sailings: 'اطّلع على الجدول',
    list_bookings: 'اطّلع على حجوزاتك',
    book_sailing: 'حجز',
    cancel_booking: 'إلغاء',
  },
  toolStatus: {
    waiting: 'في انتظارك', running: 'جارٍ', failed: 'لم يتم', declined: 'رفضته', expired: 'بلا رد',
    blocked: 'محظور', unsettled: 'النتيجة غير معروفة، راجع حجوزاتك',
  },
  toolDone: 'تم',
  stopped: 'أوقفت هذه الإجابة.',
  failures: {
    free_used: 'استخدمت الإجابات المجانية على هذا الموقع. سجّل الدخول لتكمل.',
    free_busy: 'الإجابات المجانية متوقفة اليوم. سجّل الدخول لتكمل.',
    free_refused: 'الإجابات المجانية غير متاحة هنا. سجّل الدخول لتكمل.',
    free_week_used: 'استخدمت إجابات هذا الأسبوع المجانية. اختر باقة TensorPass لتكمل.',
    account_signed_out: 'انتهت جلسة حسابك. اربطه مرة أخرى.',
    account_no_credit: 'لا رصيد متبقيًا في حسابك.',
    account_limit: 'بلغ حسابك حد الاستخدام الآن. حاول لاحقًا.',
    conversation_too_long: 'المحادثة أطول من اللازم. ابدأ محادثة جديدة.',
    provider_down: 'حسابك لا يستجيب الآن. حاول بعد قليل.',
    provider_unreachable: 'تعذر الوصول إلى حسابك. تحقق من الاتصال ثم حاول مرة أخرى.',
    answer_interrupted: 'توقفت الإجابة قبل نهايتها. حاول مرة أخرى.',
    site_declined: 'رفضت هذا الموقع في AI Wallet. اربط مرة أخرى للموافقة.',
    wallet_window_closed: 'أُغلقت نافذة AI Wallet قبل النهاية. اربط مرة أخرى.',
    wallet_locked: 'AI Wallet مقفلة. افتحها ثم حاول مرة أخرى.',
    no_account: 'لا حساب في AI Wallet بعد. أضف حسابًا ثم حاول مرة أخرى.',
    site_tools_failed: 'جدول الرحلات لا يستجيب. حاول بعد قليل.',
  },
  refusals: {
    sailing_gone: 'غادرت هذه الرحلة بالفعل. اختر رحلة أخرى.',
    seats_gone: 'لم يبقَ في هذه الرحلة هذا العدد من المقاعد.',
    booking_limit: 'الحد الأقصى 8 حجوزات. ألغِ واحدًا أولًا.',
    booking_gone: 'لم يعد هذا الحجز موجودًا.',
  },
  failed: 'تعذرت الإجابة. حاول بعد قليل.',
  guarded: 'أستطيع المساعدة في الرحلات وحجوزاتك فقط.',
  demo: 'شراع شركة خيالية تعرض AI Connect في تطبيق Angular، ولن ينتظرك مركب.',
};
