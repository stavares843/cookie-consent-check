// Fake Hotjar: a session cookie, a localStorage id and one fetch.
document.cookie = '_hjSession_1=eyJpZCI6IjEifQ; path=/';
localStorage.setItem('_hjSessionUser_1', '{"id":"1"}');
fetch('https://in.hotjar.com/api/v2/client/sites/1/visit-data', { method: 'POST', body: '{}', mode: 'no-cors' });
