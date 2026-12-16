import { useId, useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  getConfiguredVariantOptions,
  getSellableVariantOptions,
  isVariantOptionGroup,
  type OrderItemView,
  type ProductConfig,
  type ProductOptionGroup,
} from "../domain/order";
import styles from "./product-variant-picker.module.css";

type HistoricalOption = OrderItemView["selectedOptions"][number];

type Props = {
  group: ProductOptionGroup;
  selectedOptionId?: string;
  onSelect: (id: string | undefined) => void;
  onRestore?: () => void;
  historicalOption?: HistoricalOption;
  autoSelectSingle?: boolean;
  error?: string;
  disabled?: boolean;
};

export function getSingleVariantOptionId(group: ProductOptionGroup) {
  const options = getSellableVariantOptions(group);
  return options.length === 1 ? options[0].id : undefined;
}

export function SingleOptionButtons({ group, selectedId, onSelect, disabled }: {
  group: ProductOptionGroup;
  selectedId?: string;
  onSelect: (id?: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const choices = !group.required && group.minSelections === 0
    ? [{ id: "", label: "선택 안 함", priceDelta: 0, active: true }, ...group.values]
    : group.values;

  return (
    <fieldset className={styles.step} disabled={disabled}>
      <legend className={styles.legend}>{group.name}</legend>
      <div className={styles.choices}>
        {choices.map((choice) => (
          <label className={styles.choice} key={choice.id}>
            <input
              type="radio"
              name={id}
              checked={choice.active && (selectedId ?? "") === choice.id}
              disabled={!choice.active}
              onChange={() => onSelect(choice.id || undefined)}
            />
            <span>
              {choice.label}
              {!choice.active ? <small>(품절)</small>
                : choice.priceDelta > 0 && <small>+{choice.priceDelta.toLocaleString("ko-KR")}원</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function getVariantSelection(
  group: ProductOptionGroup,
  selectedOptionValueIds: string[],
  historicalOption?: HistoricalOption,
) {
  if (historicalOption && selectedOptionValueIds.includes(historicalOption.valueId)) {
    return historicalOption.valueId;
  }
  return getSellableVariantOptions(group).find((option) => selectedOptionValueIds.includes(option.id))?.id;
}

export function replaceVariantSelection(
  group: ProductOptionGroup,
  selectedOptionValueIds: string[],
  selection?: string,
  historicalOption?: HistoricalOption,
) {
  const groupIds = new Set(group.values.map((option) => option.id));
  if (historicalOption) groupIds.add(historicalOption.valueId);
  const outsideGroup = selectedOptionValueIds.filter((id) => !groupIds.has(id));
  return selection ? [...outsideGroup, selection] : outsideGroup;
}

export function historicalVariantPriceAdjustment(
  product: ProductConfig,
  selectedOptionValueIds: string[],
  historicalOptions: HistoricalOption[],
) {
  return historicalOptions.reduce((adjustment, option) => {
    if (!selectedOptionValueIds.includes(option.valueId)) return adjustment;
    const group = product.optionGroups.find((entry) => entry.id === option.groupId && isVariantOptionGroup(entry));
    if (!group) return adjustment;
    const currentPrice = group.values.find((value) => value.id === option.valueId)?.priceDelta ?? 0;
    return adjustment + option.priceDelta - currentPrice;
  }, 0);
}

export function ProductVariantPicker({
  group,
  selectedOptionId,
  onSelect,
  onRestore,
  historicalOption,
  autoSelectSingle = false,
  error,
  disabled,
}: Props) {
  const id = useId();
  const [partialSelection, setPartialSelection] = useState<Record<string, string>>({});
  const axes = group.variantAxes ?? [];
  const options = getConfiguredVariantOptions(group);
  const selected = options.find((option) => option.active && option.id === selectedOptionId);
  const selection = selected?.variantValues ?? partialSelection;
  const prefix: Record<string, string> = {};
  const steps = [];
  let matching = options;

  for (const [index, axis] of axes.entries()) {
    const matchingByValue = new Map(matching.map((option) => [option.variantValues[axis.id], option]));
    const available = axis.values.filter((value) => matchingByValue.has(value.id));
    if (available.length === 0) break;

    const final = index === axes.length - 1;
    const fixed = !final && available.length === 1;
    const selectedValueId = fixed
      ? available[0].id
      : available.find((value) => value.id === selection[axis.id])?.id;
    const choices = available.map((value) => ({
      ...value,
      option: final ? matchingByValue.get(value.id) : undefined,
    }));
    steps.push({ axis, choices, selectedValueId, previousValues: { ...prefix }, matchingOptions: matching });

    if (selectedValueId === undefined) break;
    prefix[axis.id] = selectedValueId;
    matching = matching.filter((option) => option.variantValues[axis.id] === selectedValueId);
  }

  return (
    <div
      className={styles.picker}
      role="group"
      aria-label={group.name}
      aria-describedby={error ? `${id}-error` : undefined}
    >
      {!selected && historicalOption && selectedOptionId === historicalOption.valueId && (
        <p className={styles.note}>기존 선택 · {historicalOption.valueLabel}</p>
      )}
      {steps.map(({ axis, choices, selectedValueId, previousValues, matchingOptions }) => (
        <fieldset className={styles.step} key={axis.id} disabled={disabled}>
          <legend className={styles.legend}>{axis.name}</legend>
          <div className={styles.choices}>
            {choices.map((choice) => {
              const soldOut = choice.option?.active === false;
              const price = historicalOption && historicalOption.valueId === choice.option?.id
                ? historicalOption.priceDelta
                : choice.option?.priceDelta;
              return (
                <label className={styles.choice} key={choice.id}>
                  <input
                    type="radio"
                    name={`${id}-${axis.id}`}
                    checked={!soldOut && selectedValueId === choice.id}
                    disabled={soldOut}
                    onChange={() => {
                      let optionId = choice.option?.id;
                      if (!optionId && autoSelectSingle) {
                        const candidates = matchingOptions.filter((option) => option.active && option.variantValues[axis.id] === choice.id);
                        if (candidates.length === 1) optionId = candidates[0].id;
                      }
                      setPartialSelection(optionId ? {} : { ...previousValues, [axis.id]: choice.id });
                      onSelect(optionId);
                    }}
                  />
                  <span>
                    {choice.label}
                    {soldOut ? <small>(품절)</small>
                      : price ? <small>+{price.toLocaleString("ko-KR")}원</small> : null}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {steps.length === 0 && <p className={styles.note}>현재 선택할 수 있는 조합이 없어요.</p>}
      {error && <p className="field__error" id={`${id}-error`} role="alert">{error}</p>}
      {onRestore && (
        <Button
          type="button"
          variant="ghost"
          className={styles.restore}
          disabled={disabled}
          onClick={() => {
            setPartialSelection({});
            onRestore();
          }}
        >
          기존 주문 옵션 유지
        </Button>
      )}
    </div>
  );
}
