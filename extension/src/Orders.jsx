import { useEffect, useState } from "react";

export default function Orders({ apiClient }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiClient.orders()
      .then(setOrders)
      .catch((err) => setError(err.message));
  }, [apiClient]);

  if (error) return <p className="error">{error}</p>;
  if (!orders) return <p className="muted">Loading orders…</p>;

  return <section className="card">
    <h2>Imported order history</h2>
    <p className="muted">Product details imported with your consent. This is separate from product score history.</p>
    {orders.length === 0 ? <p className="muted">No imported orders yet.</p> : (
      <ul className="order-list">
        {orders.map((order) => {
          const specs = Object.entries(order.specs || {});
          return <li className="order-item" key={order._id}>
            <strong>{order.title}</strong>
            <div className="order-meta">
              {order.category} · ₹{Number(order.price).toLocaleString("en-IN")} · {new Date(order.date).toLocaleDateString("en-IN")}
            </div>
            <div>Brand: {order.brand || "Not detected"}</div>
            {specs.length > 0 && <div className="order-specs">
              {specs.map(([key, value]) => `${key.replace(/_/g, " ")}: ${value}`).join(" · ")}
            </div>}
            <a href={order.url} target="_blank" rel="noreferrer">Open Flipkart item</a>
          </li>;
        })}
      </ul>
    )}
  </section>;
}
