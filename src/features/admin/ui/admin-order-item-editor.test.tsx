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

it('retains a stopped variant and its recorded surcharge until a different combination is selected', () => {
  const groupId = crypto.randomUUID()
  const historicalId = crypto.randomUUID()
  const currentId = crypto.randomUUID()
  const extraId = crypto.randomUUID()
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '티셔츠', description: '', unitPrice: 45000,
    stockLimit: null, remainingStock: null,
    optionGroups: [
      {
        id: groupId, name: '의류 옵션', selectionType: 'single', active: true, required: true, minSelections: 1, maxSelections: 1, sortOrder: 0,
        variantAxes: [
          { id: 'color', name: '색상', values: [{ id: 'white', label: '흰색' }] },
          { id: 'size', name: '사이즈', values: [{ id: 's', label: 'S' }, { id: 'm', label: 'M' }] },
        ],
        values: [
          { id: historicalId, label: '흰색 S', active: false, sortOrder: 0, priceDelta: 2300, variantValues: { color: 'white', size: 's' } },
          { id: currentId, label: '흰색 M', active: true, sortOrder: 1, priceDelta: 3000, variantValues: { color: 'white', size: 'm' } },
        ],
      },
      {
        id: crypto.randomUUID(), name: '추가 옵션', selectionType: 'multiple', active: true, required: false, minSelections: 0, maxSelections: 1, sortOrder: 1,
        values: [{ id: extraId, label: '뒷면 인쇄', active: true, sortOrder: 0, priceDelta: 5000 }],
      },
    ],
    customization: { initialEnabled: false, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  const item: OrderItemView = {
    id: crypto.randomUUID(), productId: product.id, productName: product.name, itemType: 'shirt',
    selectedOptions: [{ groupId, groupName: '의류 옵션', valueId: historicalId, valueLabel: '흰색 S', priceDelta: 1000 }],
    initialText: '', initialLineCount: 1, birthDate: '', stickerSelected: false, stickerCategories: [], extraRequest: '',
    unitPrice: 40000, optionSurcharge: 1000, lineAmount: 41000, images: [],
  }
  const { container } = render(<AdminOrderItemEditor orderId={crypto.randomUUID()} orderNumber="BB-0123456789"
    orderState="payment_pending" item={item} index={0} product={product} logs={[]} />)

  fireEvent.click(screen.getByRole('button', { name: '수정' }))
  expect(screen.getByText('기존 선택 · 흰색 S')).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'S' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('checkbox', { name: /^뒷면 인쇄/ }))
  expect(screen.getByText('41,000원 → 46,000원')).toBeInTheDocument()
  expect(container.querySelector('input[name="selectedOptionValueIds"]')).toHaveValue(JSON.stringify([historicalId, extraId]))

  fireEvent.click(screen.getByRole('radio', { name: /^M/ }))
  expect(screen.queryByText('기존 선택 · 흰색 S')).not.toBeInTheDocument()
  expect(screen.getByText('41,000원 → 48,000원')).toBeInTheDocument()
  expect(container.querySelector('input[name="selectedOptionValueIds"]')).toHaveValue(JSON.stringify([extraId, currentId]))
})
