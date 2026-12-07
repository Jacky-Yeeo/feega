const quotes = document.getElementById('quotes');
const count = document.getElementById('count');

async function load() {
  const [list, waiting] = await Promise.all([fetch('/api/testimonials').then((r) => r.json()), fetch('/api/waitlist-count').then((r) => r.json())]);
  count.textContent = `${waiting.n} people are already waiting`;
  quotes.innerHTML = list.map((t) => `<figure class="quote" data-testimonial="${t.id}"><blockquote>${t.quote}</blockquote><figcaption>${t.author}, ${t.role}</figcaption></figure>`).join('');
}

load();
