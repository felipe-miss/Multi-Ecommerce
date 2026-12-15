import { z } from "zod"

export const checkoutCustomerSchema = z.object({
  fullName: z.string().trim().min(1, "Escribe tu nombre completo").min(3, "Escribe al menos 3 letras").max(120),
  email: z.string().trim().min(1, "Escribe tu correo").email("Revisa el correo, por ejemplo nombre@correo.com").max(120),
  phone: z.string().trim().min(1, "Escribe tu teléfono").max(30).regex(/^\+?[\d\s().-]+$/, "Escribe un teléfono de 10 dígitos, con lada").refine((value) => {
    const digits = value.replace(/\D/g, "").length
    return digits >= 9 && digits <= 15
  }, "Escribe un teléfono de 10 dígitos, con lada"),
  city: z.string().trim().min(1, "Escribe tu ciudad").min(2, "Escribe al menos 2 letras").max(100),
  notes: z.string().max(500).optional(),
})

type CheckoutCustomerFields = Pick<z.infer<typeof checkoutCustomerSchema>, "fullName" | "email" | "phone" | "city">

const checkoutCustomerFieldLabels = {
  fullName: "nombre",
  email: "correo",
  phone: "teléfono",
  city: "ciudad",
} as const

export function buildCheckoutBlockedReason(values: Partial<CheckoutCustomerFields>) {
  const result = checkoutCustomerSchema.safeParse(values)
  const invalidFields = new Set<string>(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])))
  const fields = (Object.keys(checkoutCustomerFieldLabels) as Array<keyof typeof checkoutCustomerFieldLabels>)
    .filter((field) => invalidFields.has(field))
    .map((field) => checkoutCustomerFieldLabels[field])

  if (fields.length === 0) return ""
  const fieldList = fields.length === 1 ? fields[0] : fields.length === 2 ? `${fields[0]} y ${fields[1]}` : `${fields.slice(0, -1).join(", ")} y ${fields[fields.length - 1]}`
  return `Completa ${fieldList} para continuar.`
}
