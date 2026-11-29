// THE BUG, on purpose: trusts the URL. Anyone can type /naive-callback?reference=anything
export default async function NaiveCallback({ searchParams }) {
  const { reference } = await searchParams;
  return (
    <main>
      <h1 style={{ color: '#15803d' }}>Thank you! Order confirmed 🎉</h1>
      <p>Order {String(reference ?? '')} has been paid and will be delivered.</p>
      <p style={{ color: '#b91c1c' }}><strong>(Nothing was checked. This page believed the URL.)</strong></p>
    </main>
  );
}
