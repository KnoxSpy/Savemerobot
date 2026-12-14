import { state } from './state.js';

const D = {
  en: {
    tab_reels: 'Reels', tab_search: 'Search', tab_notifications: 'Notification', tab_profile: 'Profile',
    loading: 'Loading', views: 'views', like: 'Like', share: 'Share', save: 'Save', saved: 'Saved', more: 'More',
    no_videos: 'No videos yet', no_videos_sub: 'Send a video link to the bot and it will show up here.',
    retry: 'Try again', conn_error: 'Connection problem', conn_error_sub: 'Check your internet and try again.',
    tap_unmute: 'Tap to unmute', refreshed: 'Feed refreshed', nothing_new: 'You are all caught up',
    search_title: 'Search', search_ph: 'Search uploaders', cancel: 'Cancel', trending: 'Trending now', people: 'People',
    videos: 'Videos', recent: 'Recent searches', clear: 'Clear', no_results: 'No results', no_results_sub: 'Try a different name.',
    notif_title: 'Notification', mark_read: 'Mark all read', notif_new: 'New', notif_earlier: 'Earlier',
    notif_empty: 'No notifications yet', notif_empty_sub: 'Likes, views and saves on your videos show up here.',
    n_like: 'liked your video', n_view: 'watched your video', n_save: 'saved your video',
    t_now: 'now', t_m: 'm', t_h: 'h', t_d: 'd',
    profile_title: 'Profile', my_videos: 'My videos', saved_videos: 'Saved', followers: 'Followers',
    stat_videos: 'Videos', stat_likes: 'Likes', stat_views: 'Views',
    settings: 'Settings', upload_reels: 'Upload my videos to Reels', upload_reels_sub: 'Videos you download are shared in the feed',
    notifications: 'Notifications', notifications_sub: 'Bot messages for likes, views and saves',
    sound: 'Sound on', autoscroll: 'Auto-scroll', autoscroll_sub: 'Go to the next video when one ends',
    language: 'Language', open_bot: 'Open @SnapSavingBot', about: 'About', no_my_videos: 'No videos yet', no_my_videos_sub: 'Send a link to the bot to add your first video.',
    no_saved: 'Nothing saved', no_saved_sub: 'Tap the bookmark on a video to keep it here.',
    open_chat: 'Open chat', report: 'Report', size: 'Video size', date: 'Upload date', likes: 'Likes',
    report_q: 'Do you want to report this video?', reported: 'Report sent', link_copied: 'Link copied',
    saved_toast: 'Saved. Sent to your chat', unsaved_toast: 'Removed from saved', settings_saved: 'Saved',
    guest: 'Guest', ads: 'Ads', no_caption: 'No caption', mb: 'MB', unknown: 'Unknown', fail: 'Something went wrong',
    exit_title: 'Leave Reels?', exit_message: 'Your feed will be right here when you come back.', exit_close: 'Close App', exit_continue: 'Continue Scrolling',
    video_unavailable: 'This video is unavailable', video_unavailable_sub: 'We could not load another video. Try again in a moment.'
  },
  bn: {
    tab_reels: 'রিলস', tab_search: 'সার্চ', tab_notifications: 'নোটিফিকেশন', tab_profile: 'প্রোফাইল',
    loading: 'লোড হচ্ছে', views: 'ভিউ', like: 'লাইক', share: 'শেয়ার', save: 'সেভ', saved: 'সেভড', more: 'আরও',
    no_videos: 'এখনও কোনো ভিডিও নেই', no_videos_sub: 'বটে ভিডিও লিংক পাঠালে এখানে দেখা যাবে।',
    retry: 'আবার চেষ্টা করুন', conn_error: 'সংযোগে সমস্যা', conn_error_sub: 'ইন্টারনেট চেক করে আবার চেষ্টা করুন।',
    tap_unmute: 'সাউন্ড চালু করতে ট্যাপ করুন', refreshed: 'ফিড রিফ্রেশ হয়েছে', nothing_new: 'নতুন কিছু নেই',
    search_title: 'সার্চ', search_ph: 'আপলোডার খুঁজুন', cancel: 'বাতিল', trending: 'এখন ট্রেন্ডিং', people: 'মানুষ',
    videos: 'ভিডিও', recent: 'সাম্প্রতিক সার্চ', clear: 'মুছুন', no_results: 'কিছু পাওয়া যায়নি', no_results_sub: 'অন্য নাম দিয়ে চেষ্টা করুন।',
    notif_title: 'নোটিফিকেশন', mark_read: 'সব পড়া হয়েছে', notif_new: 'নতুন', notif_earlier: 'আগের',
    notif_empty: 'এখনও কোনো নোটিফিকেশন নেই', notif_empty_sub: 'আপনার ভিডিওর লাইক, ভিউ ও সেভ এখানে দেখাবে।',
    n_like: 'আপনার ভিডিওতে লাইক দিয়েছে', n_view: 'আপনার ভিডিও দেখেছে', n_save: 'আপনার ভিডিও সেভ করেছে',
    t_now: 'এখন', t_m: 'মি', t_h: 'ঘ', t_d: 'দি',
    profile_title: 'প্রোফাইল', my_videos: 'আমার ভিডিও', saved_videos: 'সেভড', followers: 'ফলোয়ার',
    stat_videos: 'ভিডিও', stat_likes: 'লাইক', stat_views: 'ভিউ',
    settings: 'সেটিংস', upload_reels: 'আমার ভিডিও রিলসে আপলোড', upload_reels_sub: 'আপনার ডাউনলোড করা ভিডিও ফিডে দেখাবে',
    notifications: 'নোটিফিকেশন', notifications_sub: 'লাইক, ভিউ ও সেভের বট মেসেজ',
    sound: 'সাউন্ড চালু', autoscroll: 'অটো-স্ক্রল', autoscroll_sub: 'ভিডিও শেষ হলে পরেরটিতে যাবে',
    language: 'ভাষা', open_bot: '@SnapSavingBot খুলুন', about: 'সম্পর্কে', no_my_videos: 'এখনও কোনো ভিডিও নেই', no_my_videos_sub: 'বটে লিংক পাঠিয়ে প্রথম ভিডিও যোগ করুন।',
    no_saved: 'কিছু সেভ করা নেই', no_saved_sub: 'ভিডিওর বুকমার্কে ট্যাপ করলে এখানে জমা হবে।',
    open_chat: 'চ্যাট খুলুন', report: 'রিপোর্ট', size: 'ভিডিও সাইজ', date: 'আপলোড তারিখ', likes: 'লাইক',
    report_q: 'ভিডিওটি রিপোর্ট করতে চান?', reported: 'রিপোর্ট পাঠানো হয়েছে', link_copied: 'লিংক কপি হয়েছে',
    saved_toast: 'সেভ হয়েছে। আপনার চ্যাটে পাঠানো হয়েছে', unsaved_toast: 'সেভ থেকে সরানো হয়েছে', settings_saved: 'সেভ হয়েছে',
    guest: 'অতিথি', ads: 'বিজ্ঞাপন', no_caption: 'ক্যাপশন নেই', mb: 'এমবি', unknown: 'অজানা', fail: 'কিছু একটা ভুল হয়েছে',
    exit_title: 'রিলস থেকে বের হবেন?', exit_message: 'আবার ফিরলে আপনার ফিড এখানেই থাকবে।', exit_close: 'অ্যাপ বন্ধ করুন', exit_continue: 'স্ক্রল চালিয়ে যান',
    video_unavailable: 'ভিডিওটি চালানো যাচ্ছে না', video_unavailable_sub: 'আরেকটি ভিডিও লোড করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।'
  }
};

export function t(key) { return (D[state.lang] && D[state.lang][key]) || D.en[key] || key; }

export function setLang(lang) {
  state.lang = D[lang] ? lang : 'en';
  document.documentElement.lang = state.lang;
  try { localStorage.setItem('lang', state.lang); } catch (e) { /* ignore */ }
}

export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-label]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
}

export function initialLang(tgLangCode) {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) { /* ignore */ }
  if (saved && D[saved]) return saved;
  return tgLangCode === 'bn' ? 'bn' : 'en';
}
