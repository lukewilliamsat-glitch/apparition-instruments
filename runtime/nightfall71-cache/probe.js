// Only synthetic local requests. Use a new document with the same origin and HTTP cache.
(() => {
  const send = window.fetch.bind(window);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const errors = [];
  window.addEventListener('error', e => { if (e.message) errors.push(e.message); });
  window.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  window.fetch = async (input, options = {}) => {
    const u = new URL(input.url || input, location.href);
    check(u.origin === location.origin, 'External request refused');
    if (u.pathname.startsWith('/mock/')) {
      const data = u.pathname.endsWith('get_site_operations')
        ? {store:{state:'OPEN',desired_state:'OPEN'},server_time:new Date().toISOString()} : [];
      return new Response(JSON.stringify(data), {headers:{'Content-Type':'application/json'}});
    }
    check((options.method || input.method || 'GET') === 'GET', 'Non-fixture request');
    return send(input, options);
  };
  // FIXTURE
  const q = sel => document.querySelector(sel);
  const report = data => send('/__done', {method:'POST', body:JSON.stringify(data)});
  const isHome = location.pathname === '/';
  window.addEventListener('load', async () => {
    try {
      for (let i = 0; i < 150 && !q(isHome ? '.menu-button' : '.product-quantity input'); i++) await wait(25);
      await wait(400);
      const url = new URL(location.href);
      if (!url.searchParams.has('visit')) {
        check(q(isHome ? '.menu-button' : '.product-quantity input'), 'Warm-up incomplete');
        await send('/__swap', {method:'POST'});
        url.searchParams.set('visit', 'return');
        location.replace(url);
        return;
      }
      let fixed;
      if (isHome) {
        const button = q('.menu-button'), menu = q('#mobile-nav');
        button.focus(); button.click(); await wait(100);
        check(!menu.hidden && button.getAttribute('aria-expanded') === 'true', 'Navigation failed to open');
        menu.querySelector(':scope > a').focus();
        check(menu.contains(document.activeElement), 'Focus did not enter menu');
        q('main a').focus(); await wait(80);
        check(document.activeElement === q('main a'), 'Focus did not leave menu');
        fixed = menu.hidden && button.getAttribute('aria-expanded') === 'false';
      } else {
        const field = q('.product-quantity input'), buy = q('.product-purchase button.button');
        const edit = n => { field.value = n; field.dispatchEvent(new Event('input', {bubbles:true})); };
        const quantity = () => JSON.parse(localStorage.getItem('apparition.basket.v1')).items[0].quantity;
        const warning = () => q('.product-purchase').innerText.includes('cannot exceed');
        check(field.max === '3', 'Wrong fixture stock');
        edit(2); buy.click(); await wait(175);
        check(quantity() === 2, 'Wrong initial basket');
        buy.click(); await wait(150);
        check(warning() && quantity() === 2, 'Limit did not hold');
        edit(1); await wait(80);
        check(quantity() === 2, 'Edit changed the basket');
        fixed = !warning();
      }
      check(!errors.length && document.documentElement.scrollWidth === innerWidth, 'Errors or overflow');
      await report({fixed, width:innerWidth});
    } catch (e) { await report({error:String(e)}); }
  }, {once:true});
})();
