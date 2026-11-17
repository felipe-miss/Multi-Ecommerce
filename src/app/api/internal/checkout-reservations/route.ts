import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { releaseExpiredOrderReservations } from "@/lib/payment-lifecycle"
import { isAuthorizedCron } from "@/lib/cron-auth"

// Keep used/expired OAuth states for a day for auditing, then delete them.
const CONNECT_ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000

async function cleanup(req: Request) {
  if (!isAuthorizedCron(req.headers.get("authorization"))) {
    return NextResponse.json({ message: "No autorizado" }, { status: 401 })
  }

  const released = await releaseExpiredOrderReservations(100)
  const purged = await db.stripeConnectAttempt.deleteMany({
    where: { expiresAt: { lt: new Date(Date.now() - CONNECT_ATTEMPT_RETENTION_MS) } },
  })
  return NextResponse.json({ released, purgedConnectAttempts: purged.count })
}

export const GET = cleanup
export const POST = cleanup
