import assert from "node:assert/strict"
import test from "node:test"
import {
  buildDailySeries,
  compareWithPrevious,
  mexicoDayKey,
  startOfMexicoMonth,
} from "./store-metrics"

test("usa la fecha de Ciudad de México para agrupar pedidos", () => {
  assert.equal(mexicoDayKey(new Date("2026-12-01T03:00:00Z")), "2026-11-30")
})

test("inicia el mes en el instante UTC correspondiente a medianoche en CDMX", () => {
  // México usa UTC-6 fijo desde 2022; por eso diciembre inicia a las 06:00Z.
  assert.equal(startOfMexicoMonth(new Date("2026-12-17T12:00:00Z")).toISOString(), "2026-12-01T06:00:00.000Z")
})

test("buildDailySeries incluye solo estados pagados y 30 días en CDMX", () => {
  const series = buildDailySeries([
    { createdAt: "2026-12-01T03:00:00Z", total: 100, status: "PAID" },
    { createdAt: "2026-12-01T04:00:00Z", total: 200, status: "PENDING_PAYMENT" },
    { createdAt: "2026-12-17T18:00:00Z", total: 50, status: "DELIVERED" },
  ], new Date("2026-12-17T20:00:00Z"))

  assert.equal(series.length, 30)
  assert.deepEqual(series.find((day) => day.date === "2026-11-30"), { date: "2026-11-30", revenue: 100, orders: 1 })
  assert.deepEqual(series.find((day) => day.date === "2026-12-17"), { date: "2026-12-17", revenue: 50, orders: 1 })
})

test("no calcula porcentaje cuando no existe base previa", () => {
  assert.deepEqual(compareWithPrevious(100, 0), { changePercent: null })
  assert.deepEqual(compareWithPrevious(120, 100), { changePercent: 20 })
})
