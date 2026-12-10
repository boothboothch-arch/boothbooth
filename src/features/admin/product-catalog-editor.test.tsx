import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProductCatalogEditor, type CatalogProduct } from './product-catalog-editor'

vi.mock('./actions', () => ({ saveProductAction: vi.fn(), removeProductAction: vi.fn() }))
afterEach(cleanup)

it('saves the birth date input switch with the product customization settings above option groups', () => {
  const product: CatalogProduct = {
    name: '생일티셔츠', description: '', itemType: 'shirt', unitPrice: 42000, stockLimit: null,
    sortOrder: 0, active: true, soldCount: 0, optionGroups: [],
    customizationConfig: { initialEnabled: true, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  const { container } = render(<ProductCatalogEditor saleId={crypto.randomUUID()} product={product} />)
  const checkbox = screen.getByRole('checkbox', { name: '생년월일 입력' })
  const config = () => JSON.parse((container.querySelector('input[name="customizationConfig"]') as HTMLInputElement).value)
  expect(checkbox).not.toBeChecked()
  fireEvent.click(checkbox)
  expect(config()).toMatchObject({ initialEnabled: true, birthDateEnabled: true, stickerEnabled: false })
  fireEvent.click(checkbox)
  expect(config().birthDateEnabled).toBe(false)
})
