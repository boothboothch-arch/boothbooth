import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AdminOrderItemEditor } from './admin-order-item-editor'
import type { OrderItemView, ProductConfig } from '@/features/order/domain/order'

vi.mock('@/features/admin/actions', () => ({ updateOrderItemAction: vi.fn() }))
afterEach(cleanup)

it('shows and edits the printed birth date inside the garment production information', () => {
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '생일티셔츠', description: '', unitPrice: 42000,
    stockLimit: null, remainingStock: null, optionGroups: [],
    customization: { initialEnabled: false, birthDateEnabled: true, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  const item: OrderItemView = {
    id: crypto.randomUUID(), productId: product.id, productName: product.name, itemType: 'shirt',
    selectedOptions: [], initialText: '', initialLineCount: 1, birthDate: '2000-02-29',
    stickerSelected: false, stickerCategories: [], extraRequest: '', unitPrice: 42000,
    optionSurcharge: 0, lineAmount: 42000, images: [],
  }
  const { container } = render(<AdminOrderItemEditor orderId={crypto.randomUUID()} orderNumber="BB-0123456789"
    orderState="payment_pending" item={item} index={0} product={product} logs={[]} />)
  expect(screen.getByText('2000-02-29')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '수정' }))
  fireEvent.change(screen.getByLabelText('생년월일'), { target: { value: '2020-05-06' } })
  expect(container.querySelector('input[name="birthDate"]')).toHaveValue('2020-05-06')
  fireEvent.click(screen.getByRole('button', { name: '취소' }))
  expect(screen.getByText('2000-02-29')).toBeInTheDocument()
})
