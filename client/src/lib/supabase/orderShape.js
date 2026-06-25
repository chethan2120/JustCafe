export function rowToAppOrder(row) {
  if (!row) return row;
  return {
    _id: row.id,
    table: row.table_number,
    items: row.items || [],
    total: Number(row.total_amount),
    status: row.status,
    paid: row.payment_status === "paid",
    payment_status: row.payment_status,
    customerName: row.customer_name || "",
    customerPhone: row.customer_phone || "",
    sessionId: row.session_id || "",
    createdAt: row.created_at
  };
}
