/**
 * components/Footer.tsx — Site footer
 *
 * Server Component (no "use client") — purely static markup.
 * Appears on Landing, Browse, Create, and Dashboard pages.
 */
export default function Footer() {
  return (
    <footer className="bg-[#111319] w-full py-12 px-8 border-t border-outline-variant/10 flex flex-col md:flex-row justify-between items-center">
      <div className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-6 md:mb-0">
        © 2024 DocMind Architectural Ledger
      </div>
      <div className="flex gap-8">
        {[
          { label: "API", href: "#" },
          { label: "Privacy", href: "#" },
          { label: "Terms", href: "#" },
          { label: "Github", href: "#" },
        ].map((link) => (
          <a
            key={link.label}
            href={link.href}
            className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
          >
            {link.label}
          </a>
        ))}
      </div>
    </footer>
  );
}
