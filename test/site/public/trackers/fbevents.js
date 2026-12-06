// Fake Meta Pixel: sets _fbp and fires a PageView image.
document.cookie = '_fbp=fb.1.1111.2222; path=/';
new Image().src = 'https://www.facebook.com/tr?id=1&ev=PageView';
