import { listProducts } from '../lib/store.js';

const naira = (kobo) => `₦${(kobo / 100).toLocaleString('en-NG')}`;

export default function Home() {
  const [product] = listProducts();
  return (
    <main>
      <h1>{product.name}</h1>
      <p style={{ fontSize: 24 }}>{naira(product.priceKobo)}</p>

      {/* Correct checkout: the server looks up the price itself. */}
      <form action="/api/checkout" method="post">
        <input type="hidden" name="productId" value={product.id} />
        <input type="email" name="email" defaultValue="customer@example.com" required />{' '}
        <button type="submit">Pay {naira(product.priceKobo)}</button>
      </form>

      <hr style={{ margin: '40px 0' }} />

      {/* The bug, on purpose. The amount travels from the browser, so DevTools can change it. */}
      <h2 style={{ color: '#b45309' }}>Insecure checkout (demo of the bug)</h2>
      <p>This form sends the amount from the browser. Change the hidden field in DevTools and pay less.</p>
      <form action="/api/checkout-insecure" method="post">
        <input type="hidden" name="productId" value={product.id} />
        <input type="hidden" name="amountKobo" value={product.priceKobo} />
        <input type="email" name="email" defaultValue="customer@example.com" required />{' '}
        <button type="submit">Pay (insecure)</button>
      </form>
    </main>
  );
}
