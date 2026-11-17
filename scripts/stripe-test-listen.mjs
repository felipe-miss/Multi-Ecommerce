// Local sandbox only. Secrets are loaded from disk and never printed.
import fs from "node:fs"
import { spawn } from "node:child_process"
import { config } from "dotenv"
config({ path: ".env.local", quiet: true })
const secretKey = process.env.STRIPE_TEST_SECRET_KEY
if (!secretKey?.startsWith("sk_test_")) throw new Error("Configura STRIPE_TEST_SECRET_KEY")
const child = spawn("stripe", ["listen", "--forward-to", "http://localhost:1500/api/webhooks/stripe", "--forward-connect-to", "http://localhost:1500/api/webhooks/stripe"], {
  env: { ...process.env, STRIPE_API_KEY: secretKey }, windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
})
let buffer = ""
let ready = false
function receive(chunk) {
  buffer = (buffer + chunk.toString()).slice(-16000)
  const secret = buffer.match(/whsec_[A-Za-z0-9]+/)?.[0]
  if (secret && !ready) {
    let contents = fs.readFileSync(".env.local", "utf8")
    contents = /^STRIPE_TEST_WEBHOOK_SECRET=/m.test(contents)
      ? contents.replace(/^STRIPE_TEST_WEBHOOK_SECRET=.*$/m, `STRIPE_TEST_WEBHOOK_SECRET=${secret}`)
      : `${contents.trimEnd()}\nSTRIPE_TEST_WEBHOOK_SECRET=${secret}\n`
    fs.writeFileSync(".env.local", contents)
    ready = true
    console.log("Webhook TEST conectado a localhost:1500; secreto actualizado localmente.")
  }
  process.stdout.write(chunk.toString().replace(/whsec_[A-Za-z0-9]+|sk_(?:test|live)_[A-Za-z0-9]+/g, "[OCULTO]"))
}
child.stdout.on("data", receive)
child.stderr.on("data", receive)
child.on("error", () => { console.error("No se pudo iniciar Stripe CLI"); process.exitCode = 1 })
child.on("exit", code => { process.exitCode = code ?? 1 })
process.on("SIGINT", () => child.kill())
process.on("SIGTERM", () => child.kill())
