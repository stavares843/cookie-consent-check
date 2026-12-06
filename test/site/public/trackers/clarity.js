// Fake Microsoft Clarity: _clck and one collect beacon.
document.cookie = '_clck=abc%7C2; path=/';
navigator.sendBeacon('https://x.clarity.ms/collect');
