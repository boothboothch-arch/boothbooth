import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { OrderView, ProductConfig } from '../domain/order'
import { OrderDetail } from './order-detail'

vi.mock('next/script', () => ({ default: () => null }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('lets a historical order keep no variant, even after starting and undoing a new selection', async () => {
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '티셔츠', description: '', unitPrice: 45000,
    stockLimit: null, remainingStock: null,
    customization: { initialEnabled: false, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
    optionGroups: [{
      id: crypto.randomUUID(), name: '상품 옵션', selectionType: 'single', required: true, minSelections: 1, maxSelections: 1, sortOrder: 0, active: true,
      variantAxes: [
        { id: 'color', name: '색상', values: [{ id: 'white', label: '흰색' }, { id: 'black', label: '검정' }] },
        { id: 'size', name: '사이즈', values: [{ id: 's', label: 'S' }] },
      ],
      values: ['white', 'black'].map((color) => ({
        id: crypto.randomUUID(), label: color, active: true, sortOrder: 0, priceDelta: 0, variantValues: { color, size: 's' },
      })),
    }],
  }
  const order: OrderView = {
    id: crypto.randomUUID(), saleId: crypto.randomUUID(), roundNumber: 1, saleTitle: '이니셜 주문', saleKind: 'test',
    kakaoChannelUrl: 'https://example.com', orderNumber: 'BB-0123456789', customerName: '구매자', phone: '01000000000',
    email: 'buyer@example.com', depositorName: '구매자', address: null, fulfillmentType: 'pickup', pickup: null,
    cashReceiptType: 'none', cashReceiptIdentifier: null, totalQuantity: 1, subtotalAmount: 40000, shippingFee: 0,
    baseShippingFee: 0, remoteAreaSurcharge: 0, totalAmount: 40000, deliveryZone: 'standard',
    deliveryConfig: { shippingFee: 3000, freeShippingThreshold: 80000, remoteAreaSurcharge: 3000, remotePostalRanges: [] },
    orderState: 'payment_pending', paymentState: 'pending', paymentReviewReason: null, cancellationReason: null,
    paymentDueAt: '2099-01-01T00:00:00.000Z', bank: { bankName: '은행', account: '000', holder: '판매자' },
    shipment: null, createdAt: '2026-12-15T00:00:00.000Z', availableProducts: [product],
    items: [{ id: crypto.randomUUID(), productId: product.id, productName: product.name, itemType: 'shirt',
      selectedOptions: [], initialText: '', initialLineCount: 1, birthDate: '', stickerSelected: false, stickerCategories: [],
      extraRequest: '', unitPrice: 40000, optionSurcharge: 0, lineAmount: 40000, images: [] }],
  }
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (_url, init) =>
    init?.method === 'PATCH' ? Response.json({}) : Response.json(order),
  )
  vi.stubGlobal('fetch', fetch)
  vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
  render(<OrderDetail initialOrder={order} />)

  fireEvent.click(screen.getByRole('button', { name: '주문 수정' }))
  fireEvent.click(screen.getByRole('button', { name: '변경 저장' }))
  const edit = await screen.findByRole('button', { name: '주문 수정' })
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).items[0].selectedOptionValueIds).toEqual([])

  fireEvent.click(edit)
  const picker = within(screen.getByRole('group', { name: '상품 옵션' }))
  fireEvent.click(picker.getByRole('radio', { name: '흰색' }))
  fireEvent.click(screen.getByRole('button', { name: '변경 저장' }))
  expect(picker.getByText('선택을 완료해주세요.')).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(2)

  fireEvent.click(picker.getByRole('button', { name: '기존 주문 옵션 유지' }))
  expect(picker.getByRole('radio', { name: '흰색' })).not.toBeChecked()
  expect(picker.queryByText('선택을 완료해주세요.')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '변경 저장' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4))
  expect(JSON.parse(String(fetch.mock.calls[2][1]?.body)).items[0].selectedOptionValueIds).toEqual([])
})
