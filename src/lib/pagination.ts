export type PageWindowItem = number | "ellipsis"

export function parsePageParam(value: string | string[] | undefined): number {
  const firstValue = Array.isArray(value) ? value[0] : value
  const page = Number(firstValue)

  return Number.isSafeInteger(page) && page >= 1 ? page : 1
}

export function clampPage(page: number, pages: number): number {
  const lastPage = Number.isSafeInteger(pages) && pages >= 1 ? pages : 1
  return Math.min(Math.max(Number.isSafeInteger(page) && page >= 1 ? page : 1, 1), lastPage)
}

export function getPageWindow(current: number, total: number): PageWindowItem[] {
  const lastPage = Number.isSafeInteger(total) && total >= 1 ? total : 1
  const currentPage = clampPage(current, lastPage)

  if (lastPage <= 7) return Array.from({ length: lastPage }, (_, index) => index + 1)

  const pages = new Set<number>([1, lastPage, currentPage])
  for (let page = currentPage - 1; page <= currentPage + 1; page += 1) {
    if (page >= 1 && page <= lastPage) pages.add(page)
  }

  const sortedPages = [...pages].sort((a, b) => a - b)
  const window: PageWindowItem[] = []
  sortedPages.forEach((page, index) => {
    if (index > 0 && page - sortedPages[index - 1] > 1) window.push("ellipsis")
    window.push(page)
  })
  return window
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}
