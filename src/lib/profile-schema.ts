import { z } from "zod"
import { normalizeMxPhone } from "./phone"

const phoneMessage = "Escribe un celular de 10 dígitos, por ejemplo 55 1234 5678"

export const profileSchema = z.object({
  name: z.string().min(2, "Mínimo 2 caracteres").max(60, "Máximo 60 caracteres"),
  phone: z
    .string()
    .trim()
    .max(20, "Máximo 20 caracteres")
    .refine((value) => value === "" || normalizeMxPhone(value) !== null, phoneMessage)
    .optional()
    .or(z.literal("")),
})

export type ProfileFormData = z.infer<typeof profileSchema>
