// Render with browser fonts so rupee signs and local scripts survive PDF export.
function pdfBytes(pages) {
  const parts = [], offsets = [0];
  let length = 0;
  function write(data) {
    const bytes = typeof data === "string" ? Uint8Array.from(data,c=>c.charCodeAt(0)) : data;
    parts.push(bytes);
    length += bytes.length;
  }
  function obj(id, body, stream) {
    offsets[id] = length;
    write(id + " 0 obj\n" + body);
    if (stream) {
      write("\nstream\n");
      write(stream);
      write("\nendstream");
    }
    write("\nendobj\n");
  }
  write("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const kids = pages.map((_, i) => (3 + i * 3) + " 0 R").join(" ");
  obj(2, "<< /Type /Pages /Count " + pages.length + " /Kids [" + kids + "] >>");
  pages.forEach((jpg, i) => {
    const id = 3 + i * 3;
    obj(id, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage " +
      (id+1) + " 0 R >> >> /Contents " + (id+2) + " 0 R >>");
    obj(id+1, "<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>", jpg);
    const commands = "q 595 0 0 842 0 0 cm /PageImage Do Q";
    obj(id+2, "<< /Length " + commands.length + " >>", commands);
  });
  const start = length;
  write("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10,"0") + " 00000 n \n");
  write("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return new Blob(parts, { type: "application/pdf" });
}

export function downloadInvoice(order) {
  const canvas = document.createElement("canvas");
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext("2d");
  const pages = [];
  let y;
  function begin() {
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,1190,1684);
    ctx.fillStyle = "#15472f";
    ctx.font = "bold 47px Georgia";
    ctx.fillText("Kisaan Connect",80,110);
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("INVOICE   /   " + (pages.length+1), 880,110);
    ctx.fillText("Order " + order._id,80,180);
    ctx.font = "25px sans-serif";
    y = 246;
  }
  function finish() {
    const raw = atob(canvas.toDataURL("image/jpeg",0.93).split(",")[1]);
    pages.push(Uint8Array.from(raw, c=>c.charCodeAt(0)));
  }
  function line(text) {
    if (y > 1570) { finish(); begin(); }
    ctx.fillText(text,80,y);
    y += 44;
  }
  function wrap(text) {
    let row = "";
    for (const ch of text.replace(/\s+/g," ")) {
      if(ctx.measureText(row+ch).width > 1010) { line(row); row=""; }
      row += ch;
    }
    line(row);
  }
  begin();
  line(new Date(order.createdAt).toLocaleDateString("en-IN") + (order.payment ? "   ·   TEST ONLY · No real money" : "   ·   Cash on delivery"));
  if (order.payment) wrap("Razorpay test · " + order.payment.method + " · " + order.payment.paymentId);
  if (order.customer) wrap(order.customer);
  wrap(order.address);
  line(order.phone);
  line("");
  for (const item of order.items) {
    wrap(item.name + (item.farmer ? "   /   " + item.farmer : ""));
    line(item.qty + " × ₹" + item.price + "     =     ₹" + item.qty * item.price);
    y += 16;
  }
  line("Total     ₹" + order.total.toLocaleString("en-IN"));
  line("Order record only. No tax or payment certification.");
  finish();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(pdfBytes(pages));
  link.download = "Kisaan-" + order._id + ".pdf";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
