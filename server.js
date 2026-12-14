const express = require('express');
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const admin = require('firebase-admin');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');
const FormData = require('form-data');
const fs = require('fs');
const crypto = require('crypto');
const media = require('./lib/media');
let compression = null;
try { compression = require('compression'); } catch (e) { /* optional: gzip is skipped when not installed */ }

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception occurred:', err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

const app = express();
app.disable('x-powered-by');
if (compression) app.use(compression());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const TARGET_CHANNEL = 'reelsuploder'; 
const ADMIN_ID = '7304915019'; 

const DOMAIN_NAME = process.env.DOMAIN_NAME || 'savemerobot-lpv8.onrender.com';

// Always used as the @reelsuploder channel's profile photo (never expires,
// unlike a Telegram file link).
const OFFICIAL_CHANNEL_LOGO = 'https://i.ibb.co.com/k2XxzhX4/IMG-20260816-154019-968.jpg';

// Used to upload user profile photos to ImgBB so the link never expires --
// this is what was causing old videos to show a broken/default photo.
// Move this to an environment variable in production.
const IMGBB_API_KEY = process.env.IMGBB_API_KEY || 'ca95019d75ac10f6e3411ac3a9645824';

// Shown while a video link is being processed, replacing the "⏳" emoji.
const LOADING_STICKER_FILE_ID = 'BQACAgUAAyEFAATk6e-_AAIOCWqMHyZxVof1tI4b-uvczoUglJhWAAJpIQACfadhVAEJgt88S9kZPQQ';

// Telegram's built-in full-screen "Fire" message effect (message_effect_id),
// played when the downloaded video is delivered to the user.
const TELEGRAM_EFFECT_FIRE = '5104841245755180586';

// strings অবজেক্টে সেভ ক্যাপশনের নতুন ট্রান্সলেশন যুক্ত করা হয়েছে
const strings = {
    en: {
        welcome: "Hey! 👋 Send me a link from TikTok, Instagram, YouTube, or another supported platform and I’ll bring the video right here.",
        must_join: "⚠️ You must join our channels to use this bot!",
        verify: "Verify Join",
        not_joined: "❌ You haven't joined all channels yet!",
        sending_audio: "Sending Audio...",
        video_not_found: "❌ Video not found.",
        error_fetch: "❌ Something went wrong or the video could not be found. Please send another video link.",
        error_big: "❌ This video is too large to process. Please try a shorter video.",
        join_ch: "📢 Join Channel",
        join_gr: "👥 Join Group",
        add_gr: "➕ Add Bot to Group",
        lang_btn: "Change to বাংলা",
        lang_switched: "Language changed to English.",
        settings_title: "⚙️ <b>Your Preferences & Settings</b>\n\nConfigure your Mini-App settings directly from here:",
        notify_on: "Notifications: ON 🔔",
        notify_off: "Notifications: OFF 🔕",
        upload_on: "Reels Upload: ON",
        upload_off: "Reels Upload: OFF",
        change_lang: "Language: English",
        watch_btn: "Watch video",
        
        // Added Buttons
        play_online: "Play this Video Online",
        get_music: "Get Music",
        wrong_video: "Wrong Video",
        wrong_video_deleted: "✅ Video has been removed! Please send the link of the video you want to download.",
        check_video: "Check Video 🎬",

        // Settings / "Menu" inline keyboard (from /settings)
        menu_open_app: "Open Reels",
        menu_language: "Language",
        menu_auto_upload: "Auto Upload",
        auto_upload_on_toast: "🛰️ Auto Upload is now ON",
        auto_upload_off_toast: "🛰️ Auto Upload is now OFF",

        // Video caption sent back to the user
        caption_shots_by: "Shots by:",
        caption_download_by: "Download by: @SnapSavingBot",
        caption_ads_prefix: "Ads |",
        video_ready_msg: "✅ Ready! Send another link anytime. 🎉",
        
        // New Mini-App Save Caption
        save_success_caption: "💿 <b>Save Success!</b>\n\nThis video has been saved from @SnapSavingBot. <a href=\"https://t.me/SnapSavingBot/reels\">Click here</a> for more Reels of this type.",
        
        // Dynamic Notifications
        notif_view_title: "👁️ <b>Someone watched your reel!</b>\n",
        notif_like_title: "❤️ <b>Someone liked your reel!</b>\n",
        notif_save_title: "💾 <b>Someone saved your reel directly in chat!</b>\n",
        notif_name: "Name",
        notif_total_views: "Total Views",
        notif_total_likes: "Total Likes"
    },
    bn: {
        welcome: "স্বাগতম! 👋 TikTok, Instagram, YouTube বা অন্য কোনো সমর্থিত প্ল্যাটফর্মের ভিডিও লিংক পাঠান—আমি ভিডিওটি এখানেই এনে দেব।",
        must_join: "⚠️ আমাদের চ্যানেলে জয়েন করতে হবে এই বটটি ব্যবহার করতে!",
        verify: "ভেরিফাই করুন",
        not_joined: "❌ আপনি এখনো সব চ্যানেলে জয়েন করেননি!",
        sending_audio: "অডিও পাঠানো হচ্ছে...",
        video_not_found: "❌ ভিডিও পাওয়া যায়নি।",
        error_fetch: "❌ কোন একটি সমস্যা হচ্ছে অথবা ভিডিও টি খুজে পাওয়া যায়নি অন্য ভিডিও লিংক দিন।",
        error_big: "❌ এই ভিডিওটি প্রসেস করার জন্য অনেক বড়। দয়া করে ছোট ভিডিও চেষ্টা করুন।",
        join_ch: "📢 চ্যানেলে জয়েন করুন",
        join_gr: "👥 গ্রুপে জয়েন করুন",
        add_gr: "➕ গ্রুপে বট যুক্ত করুন",
        lang_btn: "Change to English",
        lang_switched: "ভাষা পরিবর্তন করে বাংলা করা হয়েছে।",
        settings_title: "⚙️ <b>আপনার সেটিংস ও পছন্দসমূহ</b>\n\nনিচের বাটনগুলো দিয়ে আপনার মিনি অ্যাপের সেটিংস পরিবর্তন করুন:",
        notify_on: "নোটিফিকেশন: চালু 🔔",
        notify_off: "নোটিফিকেশন: বন্ধ 🔕",
        upload_on: "রিল আপলোড: চালু",
        upload_off: "রিল আপলোড: বন্ধ",
        change_lang: "ভাষা: বাংলা",
        watch_btn: "ভিডিও দেখুন",
        
        // Added Buttons
        play_online: "Play this Video Online",
        get_music: "Get Music",
        wrong_video: "Wrong Video",
        wrong_video_deleted: "✅ ভিডিওটি রিমুভ করা হয়েছে! আপনি যে ভিডিও টি ডাউনলোড করতে চান লিংক দিন।",
        check_video: "Check Video 🎬",

        // Settings / "Menu" inline keyboard (from /settings)
        menu_open_app: "রিলস দেখুন",
        menu_language: "ভাষা",
        menu_auto_upload: "অটো আপলোড",
        auto_upload_on_toast: "🛰️ অটো আপলোড চালু হয়েছে",
        auto_upload_off_toast: "🛰️ অটো আপলোড বন্ধ হয়েছে",

        // Video caption sent back to the user
        caption_shots_by: "Shots by:",
        caption_download_by: "Download by: @SnapSavingBot",
        caption_ads_prefix: "Ads |",
        video_ready_msg: "✅ প্রস্তুত! যেকোনো সময় আরেকটি লিংক পাঠান। 🎉",
        
        // New Mini-App Save Caption
        save_success_caption: "💿 <b>সেভ সফল হয়েছে!</b>\n\nএই ভিডিওটি @SnapSavingBot থেকে সেভ করা হয়েছে। এই ধরণের আরও রিল দেখতে <a href=\"https://t.me/SnapSavingBot/reels\">এখানে ক্লিক করুন</a>।",
        
        // Dynamic Notifications
        notif_view_title: "👁️ <b>কেউ আপনার রিলটি দেখেছে!</b>\n",
        notif_like_title: "❤️ <b>কেউ আপনার রিলটি লাইক করেছে!</b>\n",
        notif_save_title: "💾 <b>কেউ আপনার রিলটি চ্যাট থেকে সরাসরি সেভ করেছে!</b>\n",
        notif_name: "নাম",
        notif_total_views: "মোট ভিউ",
        notif_total_likes: "মোট লাইক"
    }
};

try {
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            databaseURL: process.env.FIREBASE_DB_URL
        });
        console.log("Firebase initialized successfully.");
    }
} catch (error) {
    console.error("Firebase Init Error:", error.message);
}

const db = admin.database();
const bot = new TelegramBot(BOT_TOKEN, { polling: true });
const userSessions = {}; 
const audioCache = {}; 

// Per-user reply keyboard. The user's id is added to the Mini App link so
// the app can identify the user even when Telegram does not pass initData
// for keyboard-button launches.
function makeChatBox(chatId, lang = 'en') {
    return {
        reply_markup: {
            keyboard: [[{ text: lang === 'bn' ? "রিলস দেখুন" : "Watch Reels", style: "success", web_app: { url: `https://${DOMAIN_NAME}/reels?uid=${encodeURIComponent(chatId)}` } }]],
            resize_keyboard: true,
            is_persistent: true,
            input_field_placeholder: lang === 'bn' ? "ডাউনলোড করতে ভিডিওর লিংক পাঠান" : "Send a video link to download"
        }
    };
}

// Uploads image bytes to ImgBB and returns the permanent public URL, or
// null if the upload failed for any reason.
async function uploadBufferToImgbb(buffer, name) {
    try {
        const form = new FormData();
        form.append('image', buffer.toString('base64'));
        form.append('name', name);

        const res = await axios.post(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, form, {
            headers: form.getHeaders()
        });

        if (res.data && res.data.success) {
            return res.data.data.url;
        }
        return null;
    } catch (err) {
        console.error("ImgBB upload failed:", err.message);
        return null;
    }
}

async function getUserProfileInfo(userId) {
    try {
        const chat = await bot.getChat(userId);
        const name = chat.first_name ? `${chat.first_name} ${chat.last_name || ''}`.trim() : (chat.title || chat.username || "Anonymous");

        const cacheRef = db.ref(`user_profile_photos/${userId}`);
        const cachedSnap = await cacheRef.once('value');
        const cached = cachedSnap.val();

        if (chat.photo && chat.photo.small_file_id) {
            // Same photo as last time and we already have a permanent
            // ImgBB link for it -- reuse it instead of re-uploading.
            if (cached && cached.fileId === chat.photo.small_file_id && cached.url) {
                return { name, photoUrl: cached.url };
            }

            const file = await bot.getFile(chat.photo.small_file_id);
            const tempTelegramUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;

            // Download the photo bytes and re-host them on ImgBB so the
            // link never expires -- this is what was causing old videos to
            // show a broken / default profile photo.
            try {
                const fileRes = await axios.get(tempTelegramUrl, { responseType: 'arraybuffer' });
                const permanentUrl = await uploadBufferToImgbb(Buffer.from(fileRes.data), `user_${userId}`);
                if (permanentUrl) {
                    await cacheRef.set({ fileId: chat.photo.small_file_id, url: permanentUrl });
                    return { name, photoUrl: permanentUrl };
                }
            } catch (uploadErr) {
                console.error("Profile photo re-host failed:", uploadErr.message);
            }

            // ImgBB upload failed -- fall back to the temporary Telegram
            // link rather than losing the photo entirely.
            return { name, photoUrl: tempTelegramUrl };
        }

        // No current Telegram photo -- reuse a previously cached one if we have it.
        if (cached && cached.url) {
            return { name, photoUrl: cached.url };
        }

        return { name, photoUrl: "https://via.placeholder.com/150" };
    } catch (err) {
        return { name: "Anonymous", photoUrl: "https://via.placeholder.com/150" };
    }
}

// Saves an in-app notification (shown in the Mini App "Notification" tab).
// The key is deterministic, so the same viewer liking/viewing the same video
// again updates one entry instead of creating duplicates.
// Returns true when the entry already existed (a repeat).
async function storeNotification(uploaderId, type, videoId, triggerId, profile) {
    try {
        const key = `${type}_${videoId}_${String(triggerId || 'x').replace(/[^0-9a-zA-Z-]/g, '')}`;
        const ref = db.ref(`notifications/${uploaderId}/${key}`);
        const existed = (await ref.once('value')).exists();
        await ref.set({
            type, videoId: String(videoId), fromId: String(triggerId || ''),
            fromName: (profile && profile.name) || 'Anonymous',
            fromPic: (profile && profile.photoUrl) || '',
            ts: admin.database.ServerValue.TIMESTAMP,
            read: false
        });
        // Keep the list short (occasional cleanup, newest 60 stay).
        if (Math.random() < 0.1) {
            const all = (await db.ref(`notifications/${uploaderId}`).once('value')).val() || {};
            const keys = Object.keys(all).sort((x, y) => (all[y].ts || 0) - (all[x].ts || 0));
            await Promise.all(keys.slice(60).map(k => db.ref(`notifications/${uploaderId}/${k}`).remove()));
        }
        return existed;
    } catch (e) {
        console.error('storeNotification failed:', e.message);
        return false;
    }
}

async function sendDynamicNotification(uploaderId, videoId, type, triggerUser = {}) {
    if (!uploaderId || String(uploaderId).startsWith('-100')) return;
    try {
        const profile = await getUserProfileInfo(triggerUser.id).catch(() => ({ name: "Anonymous", photoUrl: '' }));
        const repeated = await storeNotification(uploaderId, type, videoId, triggerUser.id, profile);

        // A repeated view by the same person is not a new event: no extra Telegram message.
        if (repeated && type === 'view') return;

        const settingsSnap = await db.ref(`users/${uploaderId}/settings`).once('value');
        const settings = settingsSnap.val() || {};
        if (settings.notifications === false) return;

        const lang = await getUserLang(uploaderId);
        const str = strings[lang];

        const videoSnap = await db.ref(`mini_app_videos/${videoId}`).once('value');
        const video = videoSnap.val() || {};
        const totalViews = video.views || 0;
        const totalLikes = video.likes || 0;
        const viewerName = profile.name || "Anonymous";

        let message = "";
        if (type === 'view') {
            message = `${str.notif_view_title}` +
                      `👤 <b>${str.notif_name}:</b> ${viewerName}\n` +
                      `📊 <b>${str.notif_total_views}:</b> ${totalViews}`;
        } else if (type === 'like') {
            message = `${str.notif_like_title}` +
                      `👤 <b>${str.notif_name}:</b> ${viewerName}\n` +
                      `📊 <b>${str.notif_total_likes}:</b> ${totalLikes}`;
        } else if (type === 'save') {
            message = `${str.notif_save_title}` +
                      `👤 <b>${str.notif_name}:</b> ${viewerName}`;
        }
        if (!message) return;

        await bot.sendMessage(uploaderId, message, {
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: [[{
                text: str.check_video,
                url: `https://t.me/SnapSavingBot/reels?startapp=${videoId}`
            }]] }
        });
    } catch (err) {
        console.error("Failed to send dynamic notification:", err.message);
    }
}

async function getSettingsKeyboard(chatId) {
    const lang = await getUserLang(chatId);
    const str = strings[lang];

    return {
        inline_keyboard: [
            [{ text: str.menu_open_app, url: "https://t.me/SnapSavingBot/reels" }],
            [
                { text: str.menu_language, callback_data: lang === 'en' ? 'setlang_bn' : 'setlang_en' },
                { text: str.menu_auto_upload, callback_data: 'toggle_upload' }
            ]
        ]
    };
}

app.get('/', (req, res) => { res.send('Bot is running...'); });

// Polled by the admin dashboard to show live Server / Bot API / Database
// status plus response time, and the current total video count.
app.get('/api/admin/health', async (req, res) => {
    const startedAt = Date.now();
    const health = {
        server: true, // reaching this handler already proves the server is up
        serverUptimeSeconds: Math.floor(process.uptime()),
        database: false,
        bot: false,
        totalVideos: 0,
        checkedAt: startedAt
    };

    try {
        await db.ref('admin_settings').limitToFirst(1).once('value');
        health.database = true;
    } catch (e) {
        health.database = false;
    }

    try {
        await bot.getMe();
        health.bot = true;
    } catch (e) {
        health.bot = false;
    }

    try {
        const snap = await db.ref('mini_app_videos').once('value');
        health.totalVideos = snap.numChildren() || 0;
    } catch (e) {
        health.totalVideos = 0;
    }

    health.responseTimeMs = Date.now() - startedAt;
    health.api = health.database && health.bot;

    res.json(health);
});
app.get('/admin', (req, res) => { res.sendFile(path.join(__dirname, 'indexadmin.html')); });
// Mini App assets must revalidate so Telegram WebView gets deploy updates.
const PUBLIC_DIR = path.join(__dirname, 'public');
const HAS_PUBLIC_BUILD = fs.existsSync(PUBLIC_DIR);
const CSS_DIR = HAS_PUBLIC_BUILD ? path.join(PUBLIC_DIR, 'css') : __dirname;
const JS_DIR = HAS_PUBLIC_BUILD ? path.join(PUBLIC_DIR, 'js') : __dirname;

app.use('/static/css', express.static(CSS_DIR, {
    maxAge: 0,
    etag: true,
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
}));
app.use('/static/js', express.static(JS_DIR, {
    maxAge: 0,
    etag: true,
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
}));
app.use('/static', express.static(PUBLIC_DIR, {
    maxAge: 0,
    etag: true,
    setHeaders: (res, filePath) => {
        if (/\.woff2?$|\.png$|\.jpe?g$|\.svg$|\.webp$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        } else {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
    }
}));
app.get(['/reels', '/reels.html'], (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(HAS_PUBLIC_BUILD ? path.join(PUBLIC_DIR, 'reels.html') : path.join(__dirname, 'reels.html'));
});

app.get('/api/admin/data', async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const currentMonth = new Date().toISOString().slice(0, 7);

        const adminSnap = await db.ref('admin_settings').once('value');
        const dailySnap = await db.ref(`daily_stats/${today}`).once('value');
        const monthlySnap = await db.ref(`monthly_stats/${currentMonth}`).once('value');
        const totalUsersSnap = await db.ref('all_users').once('value');
        const downloadsSnap = await db.ref('stats/total_downloads').once('value');
        const videosSnap = await db.ref('mini_app_videos').once('value');

        const settings = adminSnap.val() || {};
        
        settings.dailyUsers = dailySnap.numChildren() || 0;
        settings.monthlyUsers = monthlySnap.numChildren() || 0;
        settings.totalUsers = totalUsersSnap.numChildren() || 0;
        settings.totalDownloads = downloadsSnap.val() || 0;
        settings.totalVideos = videosSnap.numChildren() || 0;

        if (!settings.channels) settings.channels = [];
        if (!settings.ads) settings.ads = [];

        res.json(settings);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/settings', async (req, res) => {
    try {
        const { text, img } = req.body;
        await db.ref('admin_settings').update({ welcomeText: text, welcomeImage: img });
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/add-channel', async (req, res) => {
    try {
        const { name, user } = req.body;
        const snap = await db.ref('admin_settings/channels').once('value');
        let channels = snap.val() || [];
        channels.push({ name, user });
        await db.ref('admin_settings/channels').set(channels);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/del-channel', async (req, res) => {
    try {
        const { index } = req.body;
        const snap = await db.ref('admin_settings/channels').once('value');
        let channels = snap.val() || [];
        channels.splice(index, 1);
        await db.ref('admin_settings/channels').set(channels);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/save-ad', async (req, res) => {
    try {
        const { index, text, link } = req.body;
        const snap = await db.ref('admin_settings/ads').once('value');
        let ads = snap.val() || [];

        if (index !== undefined && index >= 0 && index < ads.length) {
            ads[index] = { text, link }; 
        } else {
            ads.push({ text, link }); 
        }

        await db.ref('admin_settings/ads').set(ads);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/admin/del-ad', async (req, res) => {
    try {
        const { index } = req.body;
        const snap = await db.ref('admin_settings/ads').once('value');
        let ads = snap.val() || [];

        if (index !== undefined && index >= 0 && index < ads.length) {
            ads.splice(index, 1);
            await db.ref('admin_settings/ads').set(ads);
        }
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// One-time fix for already-stored old videos whose uploaderPic is a broken /
// expired Telegram file link. Re-fetches each unique uploader's photo, hosts
// it permanently on ImgBB, and updates every one of their videos.
app.post('/api/admin/fix-old-photos', async (req, res) => {
    try {
        const snap = await db.ref('mini_app_videos').once('value');
        const data = snap.val() || {};

        const uploaderToVideoIds = {};
        Object.keys(data).forEach(videoId => {
            const uploaderId = data[videoId].uploaderId;
            if (!uploaderId) return;
            if (!uploaderToVideoIds[uploaderId]) uploaderToVideoIds[uploaderId] = [];
            uploaderToVideoIds[uploaderId].push(videoId);
        });

        let fixedUploaders = 0;
        let fixedVideos = 0;

        for (const uploaderId of Object.keys(uploaderToVideoIds)) {
            let newPhotoUrl = null;

            if (uploaderId.startsWith('-100') || uploaderId === TARGET_CHANNEL) {
                // The official channel always uses the fixed logo.
                newPhotoUrl = OFFICIAL_CHANNEL_LOGO;
            } else {
                const profile = await getUserProfileInfo(uploaderId).catch(() => null);
                if (profile && profile.photoUrl) newPhotoUrl = profile.photoUrl;
            }

            if (!newPhotoUrl) continue;

            for (const videoId of uploaderToVideoIds[uploaderId]) {
                await db.ref(`mini_app_videos/${videoId}/uploaderPic`).set(newPhotoUrl);
                fixedVideos++;
            }
            fixedUploaders++;
        }

        res.json({ success: true, fixedUploaders, fixedVideos });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Parses a Telegram post link into { chatId, messageId } so it can be
// forwarded. Supports public channels (t.me/username/123) and, if the bot
// is already a member, private channels (t.me/c/<internal_id>/123).
function parseTelegramPostLink(link) {
    try {
        const url = new URL((link || '').trim());
        if (!url.hostname.includes('t.me')) return null;
        const parts = url.pathname.split('/').filter(Boolean);

        if (parts[0] === 'c' && parts.length >= 3) {
            const internalId = parts[1];
            const messageId = parseInt(parts[2], 10);
            if (!internalId || !messageId) return null;
            return { chatId: `-100${internalId}`, messageId };
        }

        if (parts.length >= 2) {
            const username = parts[0];
            const messageId = parseInt(parts[1], 10);
            if (!username || !messageId) return null;
            return { chatId: `@${username}`, messageId };
        }

        return null;
    } catch (err) {
        return null;
    }
}

app.post('/api/admin/broadcast', async (req, res) => {
    const { type, photoUrl, message, buttonsText, pinMessage, postLink } = req.body;
    
    try {
        let forwardSource = null;
        let options = { parse_mode: 'HTML' };

        if (type === 'forward') {
            forwardSource = parseTelegramPostLink(postLink);
            if (!forwardSource) {
                return res.status(400).json({
                    error: "Invalid post link. Use a format like https://t.me/channelusername/123"
                });
            }
        } else {
            const inline_keyboard = [];
            if (buttonsText && buttonsText.trim()) {
                const lines = buttonsText.split('\n');
                lines.forEach(line => {
                    const parts = line.split('|');
                    if (parts.length === 2) {
                        inline_keyboard.push([{
                            text: parts[0].trim(),
                            url: parts[1].trim()
                        }]);
                    }
                });
            }
            options.reply_markup = inline_keyboard.length > 0 ? { inline_keyboard } : undefined;
        }

        const usersSnap = await db.ref('all_users').once('value');
        const users = usersSnap.val() ? Object.keys(usersSnap.val()) : [];

        let successCount = 0;
        let failCount = 0;
        let pinnedCount = 0;

        for (const userId of users) {
            try {
                let sentMessage;
                if (type === 'forward') {
                    // Bot must be an admin member of the source channel to forward its posts.
                    sentMessage = await bot.forwardMessage(userId, forwardSource.chatId, forwardSource.messageId);
                } else if (type === 'photo' && photoUrl) {
                    sentMessage = await bot.sendPhoto(userId, photoUrl, { ...options, caption: message });
                } else {
                    sentMessage = await bot.sendMessage(userId, message, options);
                }
                successCount++;

                if (pinMessage && sentMessage && sentMessage.message_id) {
                    try {
                        await bot.pinChatMessage(userId, sentMessage.message_id, { disable_notification: true });
                        pinnedCount++;
                    } catch (pinErr) {
                        // User may have blocked the bot or disabled pinning -- safe to ignore.
                    }
                }
            } catch (e) {
                failCount++;
            }
            await new Promise(resolve => setTimeout(resolve, 40)); 
        }

        res.json({ success: true, successCount, failCount, pinnedCount });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/user/profile', async (req, res) => {
    try {
        const userId = String(req.query.userId || '').replace(/[^0-9]/g, '');
        if (!userId) return res.json({ success: false });
        const chat = await bot.getChat(userId).catch(() => null);
        const info = await getUserProfileInfo(userId);
        res.json({
            success: true,
            id: userId,
            username: (chat && chat.username) || (info && info.name) || userId,
            photo: (info && info.photoUrl) || null
        });
    } catch (e) { res.json({ success: false }); }
});

app.get('/api/user/lang', async (req, res) => {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "Missing userId" });
    try {
        const lang = await getUserLang(userId);
        res.json({ lang });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ---------------------------------------------------------------------------
// Telegram Mini App identity: when the app is opened from Telegram it sends
// the signed initData; verify its HMAC so user ids can be trusted.
// ---------------------------------------------------------------------------
function verifyInitData(raw) {
    try {
        if (!raw || !BOT_TOKEN) return null;
        const params = new URLSearchParams(raw);
        const hash = params.get('hash');
        if (!hash) return null;
        params.delete('hash');
        const dataCheck = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
        const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const calc = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
        if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
        const authDate = parseInt(params.get('auth_date') || '0', 10);
        if (!authDate || Date.now() / 1000 - authDate > 7 * 86400) return null;
        return JSON.parse(params.get('user'));
    } catch (e) { return null; }
}

// Verified Telegram id when available, otherwise the id the app sent (keyboard
// launches may not carry initData).
function resolveUserId(req, fallback) {
    const u = verifyInitData(req.headers['x-tg-init-data']);
    if (u && u.id) return String(u.id);
    const f = fallback !== undefined && fallback !== null ? String(fallback).replace(/[^0-9-]/g, '') : '';
    return f || null;
}

// Short-lived cache: the feed, search and profile screens all read the same
// (max 50) video list, so one Firebase read can serve many requests.
let videoCache = { at: 0, data: null };
async function getAllVideos(force = false) {
    if (!force && videoCache.data && Date.now() - videoCache.at < 8000) return videoCache.data;
    const snap = await db.ref('mini_app_videos').once('value');
    videoCache = { at: Date.now(), data: snap.val() || {} };
    return videoCache.data;
}
function invalidateVideoCache() { videoCache = { at: 0, data: null }; }

async function getAds() {
    const adminSnap = await db.ref('admin_settings/ads').once('value');
    return adminSnap.val() || [];
}

// Adds the admin-panel ad caption and display fields to a stored video.
function decorateVideo(id, raw, ads) {
    const video = { id, ...raw };
    if (ads.length > 0) {
        const randomAd = ads[Math.floor(Math.random() * ads.length)];
        video.caption = `<a href="${randomAd.link}" target="_blank" class="caption-link"><b>${randomAd.text}</b></a>`;
    } else {
        video.caption = `<a href="https://t.me/SnapSavingBot" target="_blank" class="caption-link"><b>Visit @SnapSavingBot for more videos!</b></a>`;
    }
    video.formattedSize = video.fileSize ? `${(video.fileSize / (1024 * 1024)).toFixed(2)} MB` : "Unknown Size";
    video.formattedDate = video.timestamp ? new Date(video.timestamp).toLocaleDateString('en-US', { timeZone: 'Asia/Dhaka' }) : "Unknown Date";
    return video;
}

async function getDecoratedVideos() {
    const [data, ads] = await Promise.all([getAllVideos(), getAds()]);
    return Object.keys(data).map(key => decorateVideo(key, data[key], ads))
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

app.post('/api/videos', async (req, res) => {
    try {
        const { seenVideos, exclude, limit, offset, first } = req.body || {};
        const pageLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 30) : 10;
        const pageOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;

        const videoList = await getDecoratedVideos();

        // Unseen videos come first; if everything was seen, start over.
        let wasReset = false;
        const seenSet = new Set((seenVideos || []).map(String));
        const excludeSet = new Set((exclude || []).map(String));
        let workingList = videoList.filter(v => !seenSet.has(String(v.id)));
        if (workingList.length === 0 && videoList.length > 0) {
            workingList = videoList;
            wasReset = true;
        }
        // "exclude" = ids the app already shows (stable paging even while the seen list changes)
        workingList = workingList.filter(v => !excludeSet.has(String(v.id)));

        // Deep link: make sure the requested video is the very first item.
        let pageVideos = workingList.slice(pageOffset, pageOffset + pageLimit);
        if (first && !excludeSet.has(String(first))) {
            const target = videoList.find(v => String(v.id) === String(first));
            if (target) pageVideos = [target, ...pageVideos.filter(v => String(v.id) !== String(first))].slice(0, pageLimit);
        }

        res.json({ videos: pageVideos, wasReset, total: videoList.length, hasMore: workingList.length > pageOffset + pageLimit });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/videos', async (req, res) => {
    try {
        res.json(await getDecoratedVideos());
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/video/:id(\\d+)', async (req, res) => {
    try {
        const [data, ads] = await Promise.all([getAllVideos(), getAds()]);
        if (!data[req.params.id]) return res.status(404).json({ error: 'Video not found' });
        res.json(decorateVideo(req.params.id, data[req.params.id], ads));
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// Search by uploader name / id / video id. Empty query returns trending videos.
app.get('/api/search', async (req, res) => {
    try {
        const q = String(req.query.q || '').trim().toLowerCase().replace(/^@/, '').slice(0, 60);
        const videos = await getDecoratedVideos();
        let result;
        if (!q) {
            result = [...videos].sort((a, b) => ((b.views || 0) + (b.likes || 0) * 3) - ((a.views || 0) + (a.likes || 0) * 3)).slice(0, 20);
        } else {
            result = videos.filter(v =>
                String(v.uploaderName || '').toLowerCase().includes(q) ||
                String(v.uploaderId || '') === q ||
                String(v.id) === q
            ).slice(0, 30);
        }
        // Unique uploaders for the "People" strip
        const seen = new Map();
        result.forEach(v => {
            if (!seen.has(v.uploaderId)) seen.set(v.uploaderId, { id: v.uploaderId, name: v.uploaderName, pic: v.uploaderPic, videos: 0 });
            seen.get(v.uploaderId).videos++;
        });
        res.json({ videos: result, people: q ? [...seen.values()].slice(0, 10) : [], trending: !q });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- Telegram file streaming (Range aware, file_path cached) ----
const filePathCache = new Map();
async function getTelegramFilePath(fileId, force = false) {
    const hit = filePathCache.get(fileId);
    if (!force && hit && hit.exp > Date.now()) return hit.path;
    const file = await bot.getFile(fileId);
    filePathCache.set(fileId, { path: file.file_path, exp: Date.now() + 30 * 60 * 1000 });
    if (filePathCache.size > 300) filePathCache.delete(filePathCache.keys().next().value);
    return file.file_path;
}

app.get('/api/video/stream/:fileId', async (req, res) => {
    const { fileId } = req.params;
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;

    const open = async (force) => {
        const filePath = await getTelegramFilePath(fileId, force);
        return axios({
            method: 'get',
            url: `https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`,
            responseType: 'stream',
            headers,
            timeout: 15000,
            validateStatus: s => s < 400 || s === 416
        });
    };

    try {
        let upstream;
        try { upstream = await open(false); }
        catch (e) { upstream = await open(true); } // cached path may have expired

        const out = {
            'Content-Type': 'video/mp4',
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=86400'
        };
        if (upstream.headers['content-length']) out['Content-Length'] = upstream.headers['content-length'];
        if (upstream.headers['content-range']) out['Content-Range'] = upstream.headers['content-range'];
        res.writeHead(upstream.status, out);
        upstream.data.on('error', () => res.destroy());
        req.on('close', () => upstream.data.destroy());
        upstream.data.pipe(res);
    } catch (err) {
        if (!res.headersSent) res.status(502).send("Error streaming video.");
        else res.destroy();
    }
});

app.post('/api/video/like', async (req, res) => {
    const { videoId, isLiked, userId, username } = req.body;
    if (!videoId) return res.status(400).json({ error: "Missing videoId" });

    try {
        const videoRef = db.ref(`mini_app_videos/${videoId}`);
        const videoSnap = await videoRef.once('value');
        const video = videoSnap.val();

        if (!video) return res.status(404).json({ error: "Video not found" });

        await videoRef.child('likes').transaction((currentLikes) => {
            if (isLiked) {
                return (currentLikes || 0) + 1;
            } else {
                return Math.max(0, (currentLikes || 1) - 1);
            }
        });

        if (isLiked && video.uploaderId && video.uploaderId !== userId) {
            await sendDynamicNotification(video.uploaderId, videoId, 'like', { id: userId });
        }

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/video/view', async (req, res) => {
    const { videoId, userId } = req.body;
    if (!videoId) return res.status(400).json({ error: "Missing videoId" });

    try {
        const videoRef = db.ref(`mini_app_videos/${videoId}`);
        const videoSnap = await videoRef.once('value');
        const video = videoSnap.val();

        if (!video) return res.status(404).json({ error: "Video not found" });

        await videoRef.child('views').transaction((currentViews) => (currentViews || 0) + 1);

        if (video.uploaderId && video.uploaderId !== userId) {
            await sendDynamicNotification(video.uploaderId, videoId, 'view', { id: userId });
        }

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Mini-App থেকে সেভ বাটনে ক্লিক করলে রিকোয়েস্টে পাঠানো কাস্টম সেভ সাকসেস ক্যাপশন
app.post('/api/video/save', async (req, res) => {
    const { videoId, userId, isSaved } = req.body;
    if (!videoId || !userId) return res.status(400).json({ error: "Missing parameters" });

    try {
        const videoSnap = await db.ref(`mini_app_videos/${videoId}`).once('value');
        const video = videoSnap.val();

        if (!video) return res.status(404).json({ error: "Video not found" });

        // Remember the user's saved list (Profile > Saved tab)
        if (isSaved) await db.ref(`users/${userId}/saved/${videoId}`).set(Date.now());
        else await db.ref(`users/${userId}/saved/${videoId}`).remove();

        if (isSaved) {
            // ইউজারের ভাষা ডাটাবেজ থেকে খুঁজে নিয়ে সেই ভাষার ক্যাপশন সেট করা হচ্ছে
            const userLang = await getUserLang(userId);
            const str = strings[userLang];

            await bot.sendVideo(userId, video.fileId, {
                caption: str.save_success_caption,
                parse_mode: 'HTML'
            });

            if (video.uploaderId && video.uploaderId !== userId) {
                await sendDynamicNotification(video.uploaderId, videoId, 'save', { id: userId });
            }
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/video/report', async (req, res) => {
    const { videoId, userId, username } = req.body;
    if (!videoId) return res.status(400).json({ error: "Missing parameters" });

    try {
        const videoSnap = await db.ref(`mini_app_videos/${videoId}`).once('value');
        const video = videoSnap.val();

        if (!video) return res.status(404).json({ error: "Video not found" });

        const reporterName = username ? `@${username}` : "Unknown User";
        const adminMsg = `⚠️ <b>Video Report Alert!</b>\n\n👤 <b>Reporter:</b> ${reporterName} (ID: ${userId})\n🆔 <b>Reel ID:</b> ${videoId}`;

        await bot.sendMessage(ADMIN_ID, adminMsg, {
            parse_mode: 'HTML',
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: "Remove Video from Server", callback_data: `remove_vid_${videoId}` }
                    ]
                ]
            }
        });

        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/user/settings', async (req, res) => {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "Missing userId" });

    try {
        const snap = await db.ref(`users/${userId}/settings`).once('value');
        const settings = snap.val() || { uploadingReels: true, notifications: true };
        res.json(settings);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/user/settings', async (req, res) => {
    const { uploadingReels, notifications } = req.body || {};
    const userId = resolveUserId(req, req.body && req.body.userId);
    if (!userId) return res.status(400).json({ error: "Missing userId" });

    try {
        await db.ref(`users/${userId}/settings`).set({
            uploadingReels: uploadingReels !== false,
            notifications: notifications !== false
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Everything the Profile tab needs in one request.
app.get('/api/me', async (req, res) => {
    try {
        const userId = resolveUserId(req, req.query.userId);
        if (!userId) return res.status(400).json({ error: 'Missing userId' });

        const [info, langSnap, settingsSnap, videos, savedSnap, unreadSnap] = await Promise.all([
            getUserProfileInfo(userId).catch(() => ({ name: 'Anonymous', photoUrl: '' })),
            db.ref(`users/${userId}/lang`).once('value'),
            db.ref(`users/${userId}/settings`).once('value'),
            getAllVideos(),
            db.ref(`users/${userId}/saved`).once('value'),
            db.ref(`notifications/${userId}`).once('value')
        ]);
        const mine = Object.values(videos).filter(v => String(v.uploaderId) === String(userId));
        const notifs = Object.values(unreadSnap.val() || {});
        res.json({
            id: userId,
            name: info.name,
            photo: info.photoUrl,
            lang: langSnap.val() || 'en',
            settings: { uploadingReels: true, notifications: true, ...(settingsSnap.val() || {}) },
            stats: {
                videos: mine.length,
                likes: mine.reduce((n, v) => n + (v.likes || 0), 0),
                views: mine.reduce((n, v) => n + (v.views || 0), 0),
                saved: Object.keys(savedSnap.val() || {}).length
            },
            unread: notifs.filter(n => !n.read).length
        });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// type=mine -> videos uploaded by the user, type=saved -> videos the user saved.
app.get('/api/user/videos', async (req, res) => {
    try {
        const userId = resolveUserId(req, req.query.userId);
        if (!userId) return res.status(400).json({ error: 'Missing userId' });
        const type = req.query.type === 'saved' ? 'saved' : 'mine';
        const videos = await getDecoratedVideos();
        let list;
        if (type === 'mine') {
            list = videos.filter(v => String(v.uploaderId) === String(userId));
        } else {
            const saved = (await db.ref(`users/${userId}/saved`).once('value')).val() || {};
            list = videos.filter(v => saved[v.id]).sort((a, b) => (saved[b.id] || 0) - (saved[a.id] || 0));
        }
        res.json({ videos: list });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/user/lang', async (req, res) => {
    try {
        const userId = resolveUserId(req, req.body && req.body.userId);
        const lang = req.body && req.body.lang;
        if (!userId || !['en', 'bn'].includes(lang)) return res.status(400).json({ error: 'Bad request' });
        await db.ref(`users/${userId}/lang`).set(lang);
        res.json({ success: true, lang });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/notifications', async (req, res) => {
    try {
        const userId = resolveUserId(req, req.query.userId);
        if (!userId) return res.status(400).json({ error: 'Missing userId' });
        const all = (await db.ref(`notifications/${userId}`).once('value')).val() || {};
        const list = Object.keys(all).map(k => ({ id: k, ...all[k] }))
            .sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 50);
        res.json({ notifications: list, unread: list.filter(n => !n.read).length });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/notifications/read', async (req, res) => {
    try {
        const userId = resolveUserId(req, req.body && req.body.userId);
        if (!userId) return res.status(400).json({ error: 'Missing userId' });
        const all = (await db.ref(`notifications/${userId}`).once('value')).val() || {};
        const updates = {};
        Object.keys(all).forEach(k => { if (!all[k].read) updates[`${k}/read`] = true; });
        if (Object.keys(updates).length) await db.ref(`notifications/${userId}`).update(updates);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

async function getUserLang(chatId) {
    const snap = await db.ref(`users/${chatId}/lang`).once('value');
    return snap.val() || 'en'; 
}

async function trackUser(chatId) {
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = new Date().toISOString().slice(0, 7);
    
    await db.ref(`all_users/${chatId}`).set(true);
    await db.ref(`daily_stats/${today}/${chatId}`).set(true);
    await db.ref(`monthly_stats/${currentMonth}/${chatId}`).set(true);
}

async function getMissingChannels(userId) {
    try {
        const snap = await db.ref('admin_settings/channels').once('value');
        const allChannels = snap.val() || [];
        if (allChannels.length === 0) return [];
        let missing = [];
        for (const ch of allChannels) {
            try {
                let username = ch.user.includes('t.me/') ? `@${ch.user.split('/').pop()}` : ch.user;
                const res = await bot.getChatMember(username, userId);
                if (['left', 'kicked', 'restricted'].includes(res.status)) missing.push(ch);
            } catch (e) { missing.push(ch); }
        }
        return missing;
    } catch (e) { return []; }
}

const MAX_VIDEOS_IN_FEED = 50;

// Keeps at most MAX_VIDEOS_IN_FEED videos stored. When a new upload pushes
// the total over the limit, the oldest video(s) are removed -- both from
// the database and from the source channel post.
async function enforceVideoLimit() {
    try {
        const snap = await db.ref('mini_app_videos').once('value');
        const data = snap.val() || {};
        const entries = Object.keys(data).map(key => ({
            id: key,
            timestamp: data[key].timestamp || 0
        }));

        if (entries.length <= MAX_VIDEOS_IN_FEED) return;

        entries.sort((a, b) => a.timestamp - b.timestamp); // oldest first
        const excessCount = entries.length - MAX_VIDEOS_IN_FEED;
        const toRemove = entries.slice(0, excessCount);

        for (const item of toRemove) {
            await db.ref(`mini_app_videos/${item.id}`).remove(); invalidateVideoCache();
            await bot.deleteMessage(`@${TARGET_CHANNEL}`, parseInt(item.id)).catch(() => {});
        }
    } catch (err) {
        console.error("Failed to enforce the 50-video limit:", err.message);
    }
}

// Detects which platform a video link came from, used in the "Shots by:" line.
function detectPlatform(url) {
    const u = (url || '').toLowerCase();
    if (u.includes('tiktok.com')) return '#Tiktok';
    if (u.includes('instagram.com')) return '#Instagram';
    if (u.includes('facebook.com') || u.includes('fb.watch')) return '#Facebook';
    if (u.includes('twitter.com') || u.includes('x.com')) return '#Twitter';
    if (u.includes('youtube.com') || u.includes('youtu.be')) return '#Youtube';
    if (u.includes('pinterest.com')) return '#Pinterest';
    if (u.includes('reddit.com')) return '#Reddit';
    if (u.includes('snapchat.com')) return '#Snapchat';
    if (u.includes('likee.')) return '#Likee';
    if (u.includes('capcut.')) return '#CapCut';
    if (u.includes('threads.net')) return '#Threads';
    return '#Video';
}

// Builds the caption sent back with the downloaded video:
//   Shots by: #Tiktok
//   Download by: @SnapSavingBot
//
//   Ads | <admin panel ads text>   ("Ads |" bold)
async function buildVideoCaption(lang, sourceUrl) {
    const str = strings[lang];
    const platformTag = detectPlatform(sourceUrl);

    let adsLine = "";
    try {
        const adminSnap = await db.ref('admin_settings').once('value');
        const settings = adminSnap.val() || {};
        const ads = settings.ads || [];
        if (ads.length > 0) {
            const randomAd = ads[Math.floor(Math.random() * ads.length)];
            adsLine = `\n\n<b>${str.caption_ads_prefix}</b> <a href="${randomAd.link}">${randomAd.text}</a>`;
        }
    } catch (adErr) {}

    return `${str.caption_shots_by} ${platformTag}\n${str.caption_download_by}${adsLine}`;
}

bot.on('channel_post', async (msg) => {
    const targetChannel = TARGET_CHANNEL;

    if (msg.chat && msg.chat.username && msg.chat.username.toLowerCase() === targetChannel.toLowerCase()) {
        if (msg.video) {
            try {
                const messageId = msg.message_id;
                const dbRef = db.ref(`mini_app_videos/${messageId}`);
                const snap = await dbRef.once('value');
                if (!snap.exists()) {
                    const video = msg.video;
                    const fileId = video.file_id;
                    const fileSize = video.file_size || 0;
                    const caption = msg.caption || "";

                    let uploaderId = msg.chat.id.toString();
                    let uploaderName = `@${msg.chat.username}` || msg.chat.title || "Reels Uploader";
                    let uploaderPic = OFFICIAL_CHANNEL_LOGO;

                    await dbRef.set({
                        fileId: fileId,
                        fileSize: fileSize,
                        caption: "",
                        likes: 0,
                        views: 0,
                        uploaderId: uploaderId,
                        uploaderName: uploaderName,
                        uploaderPic: uploaderPic,
                        timestamp: admin.database.ServerValue.TIMESTAMP
                    });

                    await enforceVideoLimit();
                }
            } catch (err) {
                console.error("Secondary channel post sync error:", err.message);
            }
        }
    }
});

bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;
    if (!text) return;

    await trackUser(chatId).catch(() => {});

    if (text === "🇧🇩 বাংলা / 🇬🇧 English") {
        const currentLang = await getUserLang(chatId);
        const newLang = currentLang === 'bn' ? 'en' : 'bn';
        await db.ref(`users/${chatId}/lang`).set(newLang);
        const str = strings[newLang];
        return bot.sendMessage(chatId, str.lang_switched, makeChatBox(chatId, newLang));
    }

    if (text === '/start') {
        try {
            const lang = await getUserLang(chatId);
            const str = strings[lang];

            const snap = await db.ref('admin_settings').once('value');
            const data = snap.val() || {};
            const welcomeMsg = data.welcomeText || str.welcome;
            const welcomeImg = data.welcomeImage || "https://telegra.ph/file/default.jpg";

            try {
                await bot.sendPhoto(chatId, welcomeImg, {
                    caption: welcomeMsg
                });
            } catch (imgErr) {
                await bot.sendMessage(chatId, welcomeMsg);
            }

            const helperText = lang === 'bn'
                ? "ভিডিও ডাউনলোড করতে লিংকটি এখানে পাঠান। রিলস দেখতে নিচের বাটনে চাপ দিন।"
                : "Send a video link here to download it. Tap the button below whenever you want to browse Reels.";
            
            await bot.sendMessage(chatId, helperText, makeChatBox(chatId, lang));

        } catch (e) { console.error("Start command processing error:", e); }
    }

    if (text === '/settings') {
        const lang = await getUserLang(chatId);
        const str = strings[lang];
        const keyboard = await getSettingsKeyboard(chatId);
        return bot.sendMessage(chatId, str.settings_title, {
            parse_mode: 'HTML',
            reply_markup: keyboard
        });
    }

    if (text.startsWith('http')) {
        const lang = await getUserLang(chatId);
        const str = strings[lang];

        const missingChannels = await getMissingChannels(chatId);
        if (missingChannels.length > 0) {
            userSessions[chatId] = text;
            
            const buttons = [];
            for (let i = 0; i < missingChannels.length; i += 2) {
                const row = missingChannels.slice(i, i + 2).map(c => ({
                    text: c.name,
                    url: c.user.startsWith('http') ? c.user : `https://t.me/${c.user.replace('@','')}`
                }));
                buttons.push(row);
            }
            buttons.push([{ text: str.verify, callback_data: "verify_join" }]);

            return bot.sendMessage(chatId, `⚠️ **${str.must_join}**`, {
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: buttons }
            });
        }
        processDownload(chatId, text, msg.message_id, msg);
    }
});

bot.on('callback_query', async (q) => {
    const chatId = q.message.chat.id;
    const callbackData = q.data;
    const lang = await getUserLang(chatId);
    const str = strings[lang];

    if (callbackData === "setlang_bn" || callbackData === "setlang_en") {
        const newLang = callbackData === "setlang_bn" ? 'bn' : 'en';
        await db.ref(`users/${chatId}/lang`).set(newLang);
        const updatedStr = strings[newLang];
        
        if (q.message.text && q.message.text.includes(strings[lang].settings_title)) {
            const keyboard = await getSettingsKeyboard(chatId);
            await bot.editMessageText(updatedStr.settings_title, {
                chat_id: chatId,
                message_id: q.message.message_id,
                parse_mode: 'HTML',
                reply_markup: keyboard
            }).catch(() => {});
        } else {
            if (q.message.reply_markup && q.message.reply_markup.inline_keyboard) {
                const oldKeyboard = q.message.reply_markup.inline_keyboard;
                const newKeyboard = oldKeyboard.map(row => {
                    return row.map(btn => {
                        if (btn.callback_data === 'setlang_bn' || btn.callback_data === 'setlang_en') {
                            return {
                                text: updatedStr.lang_btn,
                                callback_data: newLang === 'en' ? 'setlang_bn' : 'setlang_en'
                            };
                        }
                        if (btn.text === strings[lang].watch_btn) {
                            return { ...btn, text: updatedStr.watch_btn };
                        }
                        if (btn.text === strings[lang].play_online) {
                            return { ...btn, text: updatedStr.play_online, style: "danger" };
                        }
                        if (btn.text === strings[lang].get_music) {
                            return { ...btn, text: updatedStr.get_music, style: "success" };
                        }
                        if (btn.text === strings[lang].wrong_video) {
                            return { ...btn, text: updatedStr.wrong_video, style: "success" };
                        }
                        return btn;
                    });
                });
                
                await bot.editMessageReplyMarkup({ inline_keyboard: newKeyboard }, {
                    chat_id: chatId,
                    message_id: q.message.message_id
                }).catch(() => {});
            }
        }

        await bot.answerCallbackQuery(q.id, { text: updatedStr.lang_switched });
        await bot.sendMessage(chatId, updatedStr.lang_switched, makeChatBox(chatId, newLang));
        return;
    }

    if (callbackData === "toggle_notify") {
        const settingsSnap = await db.ref(`users/${chatId}/settings`).once('value');
        const settings = settingsSnap.val() || { uploadingReels: true, notifications: true };
        const newNotify = settings.notifications === false;

        await db.ref(`users/${chatId}/settings`).update({ notifications: newNotify });
        const keyboard = await getSettingsKeyboard(chatId);
        
        await bot.editMessageReplyMarkup(keyboard, {
            chat_id: chatId,
            message_id: q.message.message_id
        }).catch(() => {});

        await bot.answerCallbackQuery(q.id, { text: "Notifications updated!" });
        return;
    }

    if (callbackData === "toggle_upload") {
        const settingsSnap = await db.ref(`users/${chatId}/settings`).once('value');
        const settings = settingsSnap.val() || { uploadingReels: true, notifications: true };
        const newUpload = settings.uploadingReels === false;

        await db.ref(`users/${chatId}/settings`).update({ uploadingReels: newUpload });
        const keyboard = await getSettingsKeyboard(chatId);
        
        await bot.editMessageReplyMarkup(keyboard, {
            chat_id: chatId,
            message_id: q.message.message_id
        }).catch(() => {});

        await bot.answerCallbackQuery(q.id, { text: newUpload ? str.auto_upload_on_toast : str.auto_upload_off_toast });
        return;
    }

    if (callbackData.startsWith("remove_vid_")) {
        if (q.from.id.toString() !== ADMIN_ID) {
            return bot.answerCallbackQuery(q.id, { text: "❌ Unauthorized!", show_alert: true });
        }
        
        const messageId = callbackData.replace("remove_vid_", "");
        try {
            await db.ref(`mini_app_videos/${messageId}`).remove(); invalidateVideoCache();
            await bot.deleteMessage(`@${TARGET_CHANNEL}`, parseInt(messageId)).catch(() => {});
            
            await bot.editMessageText(`✅ <b>ভিডিওটি অ্যাপ এবং সার্ভার থেকে রিমুভ করা হয়েছে!</b>`, {
                chat_id: q.message.chat.id,
                message_id: q.message.message_id,
                parse_mode: 'HTML'
            });
            
            await bot.answerCallbackQuery(q.id, { text: "Removed successfully from app!" });
        } catch (err) {
            await bot.answerCallbackQuery(q.id, { text: "Error deleting video.", show_alert: true });
        }
        return;
    }

    if (callbackData.startsWith("wrong_video_")) {
        const messageId = callbackData.replace("wrong_video_", "");
        try {
            await db.ref(`mini_app_videos/${messageId}`).remove(); invalidateVideoCache();
            await bot.deleteMessage(`@${TARGET_CHANNEL}`, parseInt(messageId)).catch(() => {});
            await bot.deleteMessage(chatId, q.message.message_id).catch(() => {});
            
            await bot.sendMessage(chatId, str.wrong_video_deleted, makeChatBox(chatId, lang));
            await bot.answerCallbackQuery(q.id, { text: "Removed successfully!" });
        } catch (err) {
            await bot.answerCallbackQuery(q.id, { text: "Error deleting video.", show_alert: true });
        }
        return;
    }

    if (callbackData === "verify_join") {
        const missingChannels = await getMissingChannels(chatId);
        if (missingChannels.length === 0) {
            await bot.deleteMessage(chatId, q.message.message_id).catch(() => {});
            const link = userSessions[chatId];
            if (link) processDownload(chatId, link, null, q.message);
        } else {
            bot.answerCallbackQuery(q.id, { text: str.not_joined, show_alert: true });
        }
    }
    
    if (callbackData === "send_audio") {
        const entry = audioCache[chatId];
        if (entry && entry.url) {
            bot.answerCallbackQuery(q.id, { text: str.sending_audio }).catch(() => {});
            await sendAudioFast(chatId, entry);
        } else {
            bot.answerCallbackQuery(q.id, { text: str.video_not_found, show_alert: true }).catch(() => {});
        }
    }
});

function getProgressBar(percent) {
    const totalBars = 10;
    const filledBars = Math.round((percent / 100) * totalBars);
    const emptyBars = totalBars - filledBars;
    return "■".repeat(filledBars) + "□".repeat(emptyBars);
}

// Reacts to a specific message with a single emoji (used to show live
// status on the user's link message: 👀 processing, 🔥 done, 💩 failed).
async function setMsgReaction(chatId, messageId, emoji) {
    if (!messageId) return;
    try {
        await bot._request('setMessageReaction', {
            form: {
                chat_id: chatId,
                message_id: messageId,
                reaction: JSON.stringify([{ type: 'emoji', emoji }])
            }
        });
    } catch (e) {
        console.error('setMessageReaction failed:', e.message);
    }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const downloadLimiter = media.createLimiter(4); // at most 4 links processed at once

// Fastest path first (Telegram fetches the URL itself); if that fails
// (>20 MB, blocked host, ...) download the file and upload it directly.
async function sendAudioFast(chatId, entry) {
    const opts = { caption: "Use This - @SnapSavingBot" };
    try {
        await bot.sendAudio(chatId, entry.url, opts);
        return;
    } catch (e) { /* fall through to manual upload */ }
    const file = media.tmpPath('.mp3');
    try {
        await media.downloadToFile(entry.url, file, { maxBytes: 49 * media.MB, timeoutMs: 30000 });
        await bot.sendAudio(chatId, fs.createReadStream(file), opts, { filename: 'audio.mp3', contentType: 'audio/mpeg' });
    } catch (e) {
        console.error('sendAudio failed:', e.message);
        bot.sendMessage(chatId, strings[await getUserLang(chatId)].error_fetch).catch(() => {});
    } finally {
        media.safeUnlink(file);
    }
}

// Calls the downloader API (timeout + one retry).
async function fetchMediaInfo(url) {
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await axios.get(`https://r-gengpt-api.vercel.app/api/video/download?url=${encodeURIComponent(url)}`, { timeout: 25000 });
            const d = res.data && res.data.data;
            if (d && Array.isArray(d.medias) && d.medias.length) return d;
            lastErr = new Error('NO_MEDIA');
        } catch (e) { lastErr = e; }
        await sleep(500);
    }
    throw lastErr;
}

function pickBestVideo(medias) {
    const videos = medias.filter(m => m && m.type === 'video' && m.url);
    if (!videos.length) return medias.find(m => m && m.url) || null;
    const sizeOf = m => Number(m.size || m.filesize || m.fileSize || 0);
    // Prefer a copy that is already small enough (fast path); otherwise the first listed.
    const small = videos.filter(m => sizeOf(m) && sizeOf(m) <= media.FEED_LIMIT_BYTES);
    return (small[0] || videos[0]);
}

async function processDownload(chatId, url, msgId, rawMsg) {
    return downloadLimiter(() => processDownloadInner(chatId, url, msgId, rawMsg));
}

async function processDownloadInner(chatId, url, msgId, rawMsg) {
    const lang = await getUserLang(chatId);
    const str = strings[lang];

    await setMsgReaction(chatId, msgId, '👀');

    const stickerMsg = await bot.sendSticker(chatId, LOADING_STICKER_FILE_ID, makeChatBox(chatId, lang)).catch(() => null);
    const loadingMsg = await bot.sendMessage(chatId, `⏳ Loading... ${getProgressBar(0)} 0%`);

    // Real progress (stage based) instead of a fake timer; edits are throttled
    // so Telegram's rate limits are never hit.
    let shown = 0, lastEdit = 0;
    const setProgress = async (p) => {
        p = Math.min(99, Math.floor(p));
        if (p <= shown || Date.now() - lastEdit < 900) return;
        shown = p; lastEdit = Date.now();
        await bot.editMessageText(`⏳ Loading... ${getProgressBar(p)} ${p}%`, {
            chat_id: chatId, message_id: loadingMsg.message_id
        }).catch(() => {});
    };

    const cleanupLoading = async () => {
        if (stickerMsg) await bot.deleteMessage(chatId, stickerMsg.message_id).catch(() => {});
        await bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
    };

    const tmpFiles = [];
    try {
        // 1) Resolve the media links
        const data = await fetchMediaInfo(url);
        await setProgress(15);

        const video = pickBestVideo(data.medias);
        if (!video) throw new Error('NO_VIDEO');
        const audio = data.medias.find(m => m.type === 'audio' && m.url);
        audioCache[chatId] = { url: audio ? audio.url : null, ts: Date.now() };

        // 2) Stream the video to disk (no big RAM buffers)
        const sourceFile = media.tmpPath('.mp4');
        tmpFiles.push(sourceFile);
        const dl = await media.downloadToFile(video.url, sourceFile, {
            onProgress: (f) => setProgress(15 + f * 45)
        });
        await setProgress(60);
        const info = await media.probe(sourceFile);

        const userSettingsSnap = await db.ref(`users/${chatId}/settings`).once('value');
        const userSettings = userSettingsSnap.val() || {};
        const uploadingReels = userSettings.uploadingReels !== false;

        // Telegram plays H.264 MP4 inline; anything else (vp9/webm, ...) is re-encoded.
        const needsTranscode = !!info.codec && info.codec !== 'h264';
        const tooBigForFeed = dl.size > media.FEED_LIMIT_BYTES;

        // 3) Feed copy: always <= 15 MB (compressed / trimmed by the server when larger)
        let feedFile = sourceFile, feedSize = dl.size;
        if (uploadingReels && (tooBigForFeed || needsTranscode)) {
            const r = await media.compressToLimit(sourceFile, media.FEED_LIMIT_BYTES, info);
            tmpFiles.push(r.file);
            feedFile = r.file; feedSize = r.size;
        }
        await setProgress(78);

        const sendMeta = {
            duration: Math.round(info.duration) || undefined,
            width: info.width || undefined,
            height: info.height || undefined,
            supports_streaming: true
        };
        const fileOpts = { filename: 'video.mp4', contentType: 'video/mp4' };

        let messageId = null;
        let finalAppLink = `https://t.me/SnapSavingBot/reels`;
        let feedFileId = null;

        if (uploadingReels) {
            try {
                const profile = await getUserProfileInfo(chatId);
                const uploaderUsername = rawMsg.from && rawMsg.from.username ? `@${rawMsg.from.username}` : (rawMsg.from && rawMsg.from.first_name || "Guest_User");
                const uploadDateStr = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Dhaka' });

                const channelPost = await bot.sendVideo(`@${TARGET_CHANNEL}`, fs.createReadStream(feedFile), {
                    caption: `Uploading Reels...`, ...sendMeta
                }, fileOpts);
                messageId = channelPost.message_id;
                feedFileId = channelPost.video.file_id;
                finalAppLink = `https://t.me/SnapSavingBot/reels?startapp=${messageId}`;

                const videoSizeMB = channelPost.video.file_size
                    ? `${(channelPost.video.file_size / (1024 * 1024)).toFixed(2)} MB`
                    : `${(feedSize / (1024 * 1024)).toFixed(2)} MB`;

                await bot.editMessageCaption(
                    `Video link : ${finalAppLink}\nVideo Size : ${videoSizeMB}\nUploder : ${uploaderUsername}\nUpload date : ${uploadDateStr}`,
                    { chat_id: `@${TARGET_CHANNEL}`, message_id: messageId }
                );

                await db.ref(`mini_app_videos/${messageId}`).set({
                    fileId: feedFileId,
                    fileSize: channelPost.video.file_size || feedSize,
                    duration: Math.round(info.duration) || 0,
                    caption: "",
                    likes: 0,
                    views: 0,
                    uploaderId: chatId.toString(),
                    uploaderName: uploaderUsername,
                    uploaderPic: profile.photoUrl,
                    timestamp: admin.database.ServerValue.TIMESTAMP
                });
                invalidateVideoCache();
                await enforceVideoLimit();
                invalidateVideoCache();

                await bot.sendMessage(ADMIN_ID,
                    `⚠️ <b>নতুন ভিডিও আপলোড হয়েছে!</b>\n\n` +
                    `🔗 <b>Video link :</b> ${finalAppLink}\n` +
                    `📦 <b>Video size :</b> ${videoSizeMB}\n` +
                    `📅 <b>Upload date :</b> ${uploadDateStr}`, {
                        parse_mode: 'HTML',
                        reply_markup: { inline_keyboard: [[{ text: "Remove this video", callback_data: `remove_vid_${messageId}` }]] }
                    });
            } catch (uploadErr) {
                console.error("Feed upload failed:", uploadErr.message);
                messageId = null; feedFileId = null;
                finalAppLink = `https://t.me/SnapSavingBot/reels`;
            }
        }
        await setProgress(92);

        // 4) The copy that goes to the user. Original quality when Telegram allows
        //    it (<= 49 MB); otherwise the (already compressed) feed copy.
        let userSource, userMeta = sendMeta;
        if (feedFileId && feedFile === sourceFile) {
            userSource = feedFileId;                              // same bytes: reuse file_id (instant)
        } else if (!needsTranscode && dl.size <= media.USER_SEND_LIMIT_BYTES) {
            userSource = fs.createReadStream(sourceFile);         // original quality
        } else if (feedFileId) {
            userSource = feedFileId;                              // compressed copy
        } else if (feedFile !== sourceFile) {
            userSource = fs.createReadStream(feedFile);           // compressed copy (feed upload failed)
        } else {
            const r = await media.compressToLimit(sourceFile, media.USER_SEND_LIMIT_BYTES - 2 * media.MB, info);
            tmpFiles.push(r.file);
            userSource = fs.createReadStream(r.file);
        }

        await db.ref('stats/total_downloads').transaction((current) => (current || 0) + 1);

        const row1 = [];
        if (audio) row1.push({ text: str.get_music, style: "success", callback_data: "send_audio" });
        if (messageId) row1.push({ text: str.wrong_video, style: "success", callback_data: `wrong_video_${messageId}` });
        const inlineKeyboardButtons = [];
        if (row1.length > 0) inlineKeyboardButtons.push(row1);
        inlineKeyboardButtons.push([{ text: str.play_online, style: "danger", url: finalAppLink }]);

        const videoCaption = await buildVideoCaption(lang, url);
        await bot.sendVideo(chatId, userSource, {
            caption: videoCaption,
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: inlineKeyboardButtons },
            message_effect_id: TELEGRAM_EFFECT_FIRE,
            ...userMeta
        }, fileOpts);

        shown = 99;
        await bot.editMessageText(`${getProgressBar(100)} 100% Success`, {
            chat_id: chatId, message_id: loadingMsg.message_id
        }).catch(() => {});
        await setMsgReaction(chatId, msgId, '🔥');

        setTimeout(() => { cleanupLoading(); }, 1000);

        // The inline keyboard can hide the persistent reply keyboard on some
        // clients; bring it back a couple of seconds after the video.
        setTimeout(() => {
            bot.sendMessage(chatId, str.video_ready_msg, makeChatBox(chatId, lang)).catch(() => {});
        }, 2500);
    } catch (e) {
        console.error('processDownload failed:', e && e.message);
        await cleanupLoading();
        await setMsgReaction(chatId, msgId, '💩');
        const tooBig = e && (e.code === 'FILE_TOO_LARGE');
        await bot.sendMessage(chatId, tooBig ? str.error_big : str.error_fetch, makeChatBox(chatId, lang)).catch(() => {});
    } finally {
        media.safeUnlink(...tmpFiles);
    }
}

// Forget stale audio links (memory hygiene).
setInterval(() => {
    const cutoff = Date.now() - 60 * 60 * 1000;
    Object.keys(audioCache).forEach(k => { if (!audioCache[k] || (audioCache[k].ts || 0) < cutoff) delete audioCache[k]; });
}, 10 * 60 * 1000).unref();

app.listen(PORT, () => { console.log(`Server started on port ${PORT}`); });
