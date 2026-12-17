import Link from "next/link"
import { Mail, Phone } from "lucide-react"
import type { Metadata } from "next"
import { buildKeywords } from "@/lib/seo"
import { helpFaq } from "@/lib/help-faq"
import { jsonLdScript } from "@/lib/seo-jsonld"

export const metadata: Metadata = {
  title: "Centro de ayuda",
  description: "Soporte para compradores y vendedores de AionSite Shop.",
  keywords: buildKeywords("Centro de ayuda", ["soporte", "ayuda", "atención al cliente"]),
  alternates: { canonical: "/help" },
}

const quickLinks = [
  { href: "/orders", label: "Buscar mi pedido" },
  { href: "/account/orders", label: "Mis pedidos" },
  { href: "/onboarding", label: "Abrir mi tienda" },
]

function FaqSection({ audience, title }: { audience: "buyer" | "seller"; title: string }) {
  return (
    <section aria-labelledby={`${audience}-faq-title`} className="space-y-3">
      <h2 id={`${audience}-faq-title`} className="text-xl font-semibold">{title}</h2>
      <div className="space-y-2">
        {helpFaq.filter((faq) => faq.audience === audience).map((faq) => (
          <details key={faq.id} className="rounded-xl border bg-card px-4">
            <summary className="flex min-h-11 cursor-pointer items-center py-3 font-medium leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              {faq.question}
            </summary>
            <div className="space-y-3 pb-4 pr-2 text-sm leading-relaxed text-muted-foreground">
              <p>{faq.answer}</p>
              {faq.link && <Link className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={faq.link.href}>{faq.link.label}</Link>}
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}

export default function HelpPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: helpFaq.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  }

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd) }} />
      <div className="mx-auto max-w-3xl space-y-10">
        <div>
          <h1 className="mb-4 text-3xl font-bold md:text-4xl">Centro de ayuda</h1>
          <p className="text-lg text-muted-foreground">Respuestas claras para comprar y vender en AionSite Shop.</p>
        </div>
        <nav aria-label="Accesos rápidos" className="grid gap-3 sm:grid-cols-3">
          {quickLinks.map((link) => (
            <Link key={link.href} href={link.href} className="flex min-h-11 items-center justify-center rounded-xl border bg-card px-4 py-3 text-center text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-10">
          <FaqSection audience="buyer" title="Si compras" />
          <FaqSection audience="seller" title="Si vendes" />
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <h2 className="mb-4 font-semibold">Contacto</h2>
          <div className="flex flex-col gap-3 text-sm text-muted-foreground">
            <Link href="mailto:ayuda@aionsite.com.mx" className="flex min-h-11 items-center gap-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Mail className="h-4 w-4" aria-hidden="true" />
              ayuda@aionsite.com.mx
            </Link>
            <Link href="tel:+529381573988" className="flex min-h-11 items-center gap-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Phone className="h-4 w-4" aria-hidden="true" />
              +52 938 157 3988
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
