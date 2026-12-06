// Fake Google tag: sets the GA cookies and sends one collect hit.
document.cookie = '_ga=GA1.1.1111.2222; path=/';
document.cookie = '_ga_TEST=GS1.1.3333; path=/';
navigator.sendBeacon('https://region1.google-analytics.com/g/collect?v=2&tid=G-TEST&en=page_view');
