# রাতচরা ও হারানো তারা (The Little Robot & The Fallen Star)

একটি ২ মিনিটের **9:16 ভার্টিক্যাল (Shorts / Reels)** স্টাইলাইজড থ্রিডি অ্যানিমেটেড গল্প—তৈরি করা হয়েছে Three.js, হেডলেস Chromium, প্রসিডিউরাল Node.js সাউন্ডট্র্যাক/SFX এবং FFmpeg দিয়ে।

## ডাউনলোড করুন (Releases)
ফাইনাল MP4 ভিডিও ফাইলগুলো এই রিপোজিটরির **Releases** সেকশনে আপলোড করা আছে:
- `ratchora_o_harano_tara_9x16.mp4` — HD ভার্সন (`720×1280`, 24fps, ~35 MB)
- `ratchora_o_harano_tara_9x16_mobile.mp4` — মোবাইল/কমপ্যাক্ট ভার্সন (`540×960`, 24fps, ~6.7 MB)

## ফোল্ডার কাঠামো
- `story-3d-video/public/index.html` — ক্যানভাস ও বাংলা সাবটাইটেল/টাইটেল ওভারলে (`Noto Sans Bengali`)
- `story-3d-video/public/scene.js` — সম্পূর্ণ ৭-দৃশ্যের Three.js ৩ডি সিন, চরিত্র ও ক্যামেরা ডিরেক্টর
- `story-3d-video/generate_audio.mjs` — স্টেরিও ৪৪.১ kHz সাউন্ডট্র্যাক ও সাউন্ড ইফেক্ট জেনারেটর
- `story-3d-video/render.mjs` — প্যারালাল হেডলেস Chrome ফ্রেম রেন্ডারার

## পুনরায় রেন্ডার করার নিয়ম
```bash
cd story-3d-video
npm install
node generate_audio.mjs
node render.mjs --test        # প্রিভিউ ফ্রেম দেখতে
node render.mjs --workers=4   # সম্পূর্ণ ২,৮৮০ ফ্রেম রেন্ডার করতে
ffmpeg -y -framerate 24 -i frames/frame_%05d.jpg -i soundtrack.wav \
  -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -ar 44100 -movflags +faststart -shortest \
  ratchora_o_harano_tara_9x16.mp4
```
