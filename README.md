# ClipForge AI — Android MVP 0.1

This is a browser-based PWA prototype. It is not an APK.

## What works
- Select a local video file from Android.
- Preview the video.
- Scan decoded audio for high-activity/loudness windows (heuristic suggestions only).
- Set start/end times and create a list of clips.
- Export selected segments as WebM using the browser's MediaRecorder API.
- Center-crop to 9:16 when Vertical Shorts is selected.
- Install as a PWA from Chrome when hosted over HTTPS.

## Known MVP limitations
- Audio peaks are not true AI understanding and do not guarantee funny moments.
- 9:16 uses a center crop; it does not automatically track a character or vehicle.
- No captions or MP4 export yet.
- Export uses browser video capture and may not be supported by every Android browser/device.
- Large videos may exceed available phone memory.
- The app does not download videos from YouTube or bypass permissions/DRM.

## Run / install
1. Host these files on an HTTPS static host (for example GitHub Pages).
2. Open the hosted URL in Chrome on Android.
3. Use Chrome menu → Add to Home screen / Install app.
4. Choose a video you own or are licensed/authorized to edit.

No paid API key is required. The app processes the selected video locally in the browser.
