import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import type {
  ProductOptionGroup,
  ProductOptionValue,
  ProductVariantAxis,
} from "@/features/order/domain/order";
import { Button } from "@/shared/ui/button";
import styles from "./product-variant-editor.module.css";

type Mapping = NonNullable<ProductOptionValue["variantValues"]>;
type PatchGroup = (patch: Partial<ProductOptionGroup>) => void;
type VariantBatch = { prefix: Mapping; options: ProductOptionValue[] };

const apparelAxes = ["대상", "의류 종류", "색상", "사이즈"];
const labelLimit = 80;

function makeAxis(name = ""): ProductVariantAxis {
  return { id: crypto.randomUUID(), name, values: [] };
}

function parseLabels(text: string) {
  return new Set(text.split(/[,\t\r\n]+/).map((part) => part.trim()).filter(Boolean));
}

function valueLabel(axis: ProductVariantAxis, valueId: string | undefined) {
  return axis.values.find((value) => value.id === valueId)?.label ?? "";
}

function describeMapping(axes: ProductVariantAxis[], mapping: Mapping) {
  return axes.map((axis) => valueLabel(axis, mapping[axis.id])).join(" · ");
}

function AxisEditor({
  axis, index, total, references, onChange, onMove, onRemove,
}: {
  axis: ProductVariantAxis;
  index: number;
  total: number;
  references: Set<string>;
  onChange: (axis: ProductVariantAxis) => void;
  onMove: (direction: number) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(!axis.values.length);
  const [input, setInput] = useState("");
  const existingLabels = new Set(axis.values.map((value) => value.label.trim()));
  const newLabels = Array.from(parseLabels(input)).filter((label) => !existingLabels.has(label));
  const tooLong = newLabels.some((label) => label.length > labelLimit);
  const axisName = axis.name || "항목 " + (index + 1);

  function addValues() {
    onChange({
      ...axis,
      values: [
        ...axis.values,
        ...newLabels.map((label) => ({ id: crypto.randomUUID(), label })),
      ],
    });
    setInput("");
  }

  return (
    <details className={styles.details} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>{axisName}</strong>
        <span>{axis.values.length}개 값</span>
      </summary>
      {open && <div className={styles.detailsBody}>
        <div className={styles.inline}>
          <label className="field">
            <span>항목 이름</span>
            <input aria-label={"선택 항목 " + (index + 1) + " 이름"} maxLength={labelLimit} value={axis.name} onChange={(event) => onChange({ ...axis, name: event.target.value })} />
          </label>
          <div className={styles.actions}>
            <Button type="button" variant="ghost" disabled={index === 0} aria-label={axisName + " 위로 이동"} onClick={() => onMove(-1)}><ArrowUp size={16} /></Button>
            <Button type="button" variant="ghost" disabled={index === total - 1} aria-label={axisName + " 아래로 이동"} onClick={() => onMove(1)}><ArrowDown size={16} /></Button>
            <Button type="button" variant="ghost" disabled={references.size > 0} aria-label={axisName + " 항목 삭제"} title={references.size ? "판매 조합에서 사용 중인 항목입니다" : undefined} onClick={onRemove}><Trash2 size={16} /></Button>
          </div>
        </div>

        {axis.values.length > 0 && <div className={styles.valueGrid}>
          {axis.values.map((value, valueIndex) => <div className={styles.value} key={value.id}>
            <input aria-label={axisName + " 값 " + (valueIndex + 1)} maxLength={labelLimit} value={value.label} onChange={(event) => {
              onChange({ ...axis, values: axis.values.map((item) => item.id === value.id ? { ...item, label: event.target.value } : item) });
            }} />
            <Button type="button" variant="ghost" aria-label={axisName + " " + value.label + " 삭제"} disabled={references.has(value.id)} title={references.has(value.id) ? "판매 조합에서 사용 중인 값입니다" : undefined} onClick={() => onChange({ ...axis, values: axis.values.filter((item) => item.id !== value.id) })}><Trash2 size={14} /></Button>
          </div>)}
        </div>}

        <div className={styles.inline}>
          <label className="field">
            <span>{axisName} 값 추가</span>
            <textarea rows={1} placeholder="쉼표나 줄바꿈으로 여러 값 입력" value={input} onChange={(event) => setInput(event.target.value)} />
          </label>
          <Button type="button" variant="secondary" disabled={!newLabels.length || tooLong} onClick={addValues}>값 추가</Button>
        </div>
        {tooLong && <p className="text-danger">선택값은 {labelLimit}자까지 입력할 수 있어요.</p>}
      </div>}
    </details>
  );
}

function MappingFields({
  axes, mapping, fixedMapping, onChange,
}: {
  axes: ProductVariantAxis[];
  mapping: Mapping;
  fixedMapping?: Mapping;
  onChange: (mapping: Mapping) => void;
}) {
  return <div className={styles.selectGrid}>
    {axes.map((axis) => <label className="field" key={axis.id}>
      <span>{axis.name || "이름 없는 항목"}</span>
      <select value={mapping[axis.id] ?? ""} disabled={Boolean(fixedMapping?.[axis.id])} onChange={(event) => {
        const next = { ...mapping };
        if (event.target.value) next[axis.id] = event.target.value;
        else delete next[axis.id];
        onChange(next);
      }}>
        <option value="">선택</option>
        {axis.values.map((value) => <option value={value.id} key={value.id}>{value.label}</option>)}
      </select>
    </label>)}
  </div>;
}

function BulkEditor({
  axes, group, copy, onChange,
}: {
  axes: ProductVariantAxis[];
  group: ProductOptionGroup;
  copy?: VariantBatch;
  onChange: PatchGroup;
}) {
  const prefixAxes = axes.slice(0, -1);
  const lastAxis = axes[axes.length - 1];
  const [prefix, setPrefix] = useState<Mapping>(copy?.prefix ?? {});
  const [paste, setPaste] = useState("");
  const [picks, setPicks] = useState(() => new Set(copy?.options.flatMap((option) => {
    const valueId = option.variantValues?.[lastAxis.id];
    return valueId ? [valueId] : [];
  })));
  const [copiedOptions, setCopiedOptions] = useState(copy?.options ?? []);
  const [status, setStatus] = useState("");

  const prefixReady = prefixAxes.every((axis) => axis.values.some((value) => value.id === prefix[axis.id] && value.label.trim()));
  const labels = parseLabels(paste);
  const suffixByLabel = new Map(lastAxis.values.map((value) => [value.label.trim(), value]));
  for (const value of lastAxis.values) {
    if (picks.has(value.id) && value.label.trim()) labels.add(value.label.trim());
  }
  const existingSuffixIds = new Set(group.values.flatMap((option) => {
    const mapping = option.variantValues ?? {};
    const samePrefix = prefixAxes.every((axis) => mapping[axis.id] === prefix[axis.id]);
    return samePrefix ? [mapping[lastAxis.id]] : [];
  }));
  const newChoices = Array.from(labels).filter((label) => !existingSuffixIds.has(suffixByLabel.get(label)?.id ?? ""));
  const tooLong = newChoices.some((label) => label.length > labelLimit);
  const existingCount = labels.size - newChoices.length;
  const addReady = prefixReady && Boolean(lastAxis.name.trim()) && newChoices.length > 0 && !tooLong;

  function addCombinations() {
    const newAxisValues: ProductVariantAxis["values"] = [];
    const added = newChoices.map((label, index) => {
      const existingValue = suffixByLabel.get(label);
      const valueId = existingValue?.id ?? crypto.randomUUID();
      if (!existingValue) newAxisValues.push({ id: valueId, label });
      const copied = copiedOptions.find((option) => option.variantValues?.[lastAxis.id] === valueId);
      const variantValues = Object.fromEntries(prefixAxes.map((axis) => [axis.id, prefix[axis.id]]));
      variantValues[lastAxis.id] = valueId;
      return {
        id: crypto.randomUUID(),
        label: [describeMapping(prefixAxes, prefix), existingValue?.label ?? label].filter(Boolean).join(" · "),
        priceDelta: copied?.priceDelta ?? 0,
        active: copied?.active ?? true,
        sortOrder: group.values.length + index,
        variantValues,
      };
    });

    onChange({
      variantAxes: [...prefixAxes, { ...lastAxis, values: [...lastAxis.values, ...newAxisValues] }],
      values: [...group.values, ...added],
    });
    setPicks(new Set());
    setPaste("");
    setCopiedOptions([]);
    setStatus(added.length + "개 조합을 추가했어요.");
  }

  return (
    <div className={styles.bulk}>
      <h4>조합 일괄 추가</h4>
      {prefixAxes.length > 0 && <MappingFields axes={prefixAxes} mapping={prefix} onChange={setPrefix} />}
      <label className="field">
        <span>{lastAxis.name || "마지막 항목"} 입력</span>
        <textarea rows={2} placeholder="쉼표나 줄바꿈으로 여러 값 입력" value={paste} onChange={(event) => setPaste(event.target.value)} />
      </label>
      {lastAxis.values.length > 0 && <details className={styles.pickList}>
        <summary>등록된 {lastAxis.name || "값"} 선택{picks.size > 0 && " · " + picks.size + "개"}</summary>
        <div className={styles.actions}>
          {lastAxis.values.map((value) => <label className="checkbox" key={value.id}>
            <input type="checkbox" checked={picks.has(value.id)} onChange={(event) => {
              const checked = event.target.checked;
              setPicks((current) => {
                const next = new Set(current);
                if (checked) next.add(value.id);
                else next.delete(value.id);
                return next;
              });
            }} />
            <span>{value.label}</span>
          </label>)}
        </div>
      </details>}
      {copiedOptions.length > 0 && <p>복사할 값의 추가금과 사용 상태를 가져왔어요. 변경할 항목을 선택해주세요.</p>}
      <div className={styles.toolbar}>
        <p aria-live="polite">
          {!prefixReady ? "앞의 선택 항목을 모두 지정해주세요." : "새 조합 " + newChoices.length + "개 · 이미 등록 " + existingCount + "개"}
        </p>
        <Button type="button" disabled={!addReady} onClick={addCombinations}><Plus size={14} /> {prefixReady && newChoices.length > 0 ? newChoices.length + "개 조합 추가" : "조합 추가"}</Button>
      </div>
      {tooLong && <p className="text-danger">선택값은 {labelLimit}자까지 입력할 수 있어요.</p>}
      <p className={styles.feedback} role="status">{status}</p>
    </div>
  );
}

function CombinationBatch({
  batch, axes, savedOptions, onPatch, onDeleteNew, onCopy,
}: {
  batch: VariantBatch;
  axes: ProductVariantAxis[];
  savedOptions: Map<string, ProductOptionValue>;
  onPatch: (ids: string[], patch: Partial<ProductOptionValue>) => void;
  onDeleteNew: (optionId: string) => void;
  onCopy: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const lastAxis = axes[axes.length - 1];
  const activeCount = batch.options.filter((option) => option.active).length;
  const title = describeMapping(axes.slice(0, -1), batch.prefix) || "전체 조합";
  const shortList = batch.options.slice(0, 6).map((option) => valueLabel(lastAxis, option.variantValues?.[lastAxis.id])).join(", ");
  const additionalCount = batch.options.length - 6;

  return (
    <details className={styles.details} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>{title}</strong>
        <span>{shortList}{additionalCount > 0 && " 외 " + additionalCount + "개"} · 판매 중 {activeCount}/{batch.options.length}</span>
      </summary>
      {open && <div className={styles.detailsBody}>
        <div className={styles.actions}>
          {axes.length > 1 && <Button type="button" variant="secondary" onClick={onCopy}><Copy size={14} /> 이 조합 복사</Button>}
          <Button type="button" variant="secondary" disabled={activeCount === batch.options.length} onClick={() => onPatch(batch.options.map((option) => option.id), { active: true })}>모두 사용</Button>
          <Button type="button" variant="secondary" disabled={!activeCount} onClick={() => onPatch(batch.options.map((option) => option.id), { active: false })}>모두 숨김</Button>
        </div>
        <div className={styles.inline}>
          <label className="field">
            <span>공통 추가금</span>
            <input type="number" min="0" step="1" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <Button type="button" variant="secondary" disabled={price === "" || !Number.isInteger(Number(price)) || Number(price) < 0} onClick={() => {
            onPatch(batch.options.map((option) => option.id), { priceDelta: Number(price) });
            setPrice("");
          }}>추가금 일괄 적용</Button>
        </div>
        {batch.options.map((option) => {
          const label = valueLabel(lastAxis, option.variantValues?.[lastAxis.id]);
          const savedOption = savedOptions.get(option.id);
          return <div className={styles.combination} key={option.id}>
            <strong>{label}</strong>
            <label className="field"><span>{label} 추가금</span><input type="number" min="0" step="1" value={option.priceDelta} onChange={(event) => onPatch([option.id], { priceDelta: Number(event.target.value) })} /></label>
            <label className="checkbox"><input type="checkbox" checked={option.active} onChange={(event) => onPatch([option.id], { active: event.target.checked })} /><span>{label} 사용</span></label>
            {!savedOption && <Button type="button" variant="ghost" aria-label={label + " 조합 삭제"} onClick={() => onDeleteNew(option.id)}><Trash2 size={14} /></Button>}
            {axes.some((axis) => !savedOption?.variantValues?.[axis.id]) && <details className={styles.mapping}>
              <summary>선택 항목 편집</summary>
              <MappingFields axes={axes} mapping={option.variantValues ?? {}} fixedMapping={savedOption?.variantValues} onChange={(variantValues) => onPatch([option.id], { variantValues })} />
            </details>}
          </div>;
        })}
      </div>}
    </details>
  );
}

export function ProductVariantEditor({
  group, axes, onChange, savedGroup, onCancel,
}: {
  group: ProductOptionGroup;
  axes: ProductVariantAxis[];
  onChange: PatchGroup;
  savedGroup?: ProductOptionGroup;
  onCancel: () => void;
}) {
  const [copy, setCopy] = useState<{ revision: number; batch: VariantBatch }>();
  const [filter, setFilter] = useState("");
  const bulkRef = useRef<HTMLDivElement>(null);
  const references = new Map(axes.map((axis) => [axis.id, new Set<string>()]));
  const validValueIds = new Map(axes.map((axis) => [axis.id, new Set(axis.values.map((value) => value.id))]));
  const prefixAxes = axes.slice(0, -1);
  const batches = new Map<string, VariantBatch>();
  const incomplete: ProductOptionValue[] = [];

  for (const option of group.values) {
    const mapping = option.variantValues ?? {};
    for (const [axis, value] of Object.entries(mapping)) {
      if (value) references.get(axis)?.add(value);
    }

    const complete = axes.length > 0 && axes.every((axis) => validValueIds.get(axis.id)?.has(mapping[axis.id]));
    if (!complete) {
      incomplete.push(option);
      continue;
    }
    const prefix = Object.fromEntries(prefixAxes.map((axis) => [axis.id, mapping[axis.id]]));
    const key = JSON.stringify(prefix);
    const batch = batches.get(key);
    if (batch) batch.options.push(option);
    else batches.set(key, { prefix, options: [option] });
  }

  const visibleBatches = Array.from(batches).filter(([, batch]) => {
    const query = filter.trim().toLowerCase();
    return !query || batch.options.some((option) => describeMapping(axes, option.variantValues ?? {}).toLowerCase().includes(query));
  });
  const savedOptions = new Map(savedGroup?.values.map((option) => [option.id, option]));

  function patchOptions(optionIds: string[], patch: Partial<ProductOptionValue>) {
    const ids = new Set(optionIds);
    onChange({ values: group.values.map((option) => ids.has(option.id) ? { ...option, ...patch } : option) });
  }

  function moveAxis(index: number, direction: number) {
    const next = [...axes];
    const [axis] = next.splice(index, 1);
    next.splice(index + direction, 0, axis);
    changeAxes(next);
  }

  function changeAxes(variantAxes: ProductVariantAxis[]) {
    setCopy(undefined);
    onChange({ variantAxes });
  }

  return (
    <section className={styles.editor} aria-label="판매 조합 설정">
      <div className={styles.toolbar}>
        <label className="field">
          <span>조합 그룹 이름</span>
          <input maxLength={labelLimit} value={group.name} onChange={(event) => onChange({ name: event.target.value })} />
        </label>
        {!savedGroup?.variantAxes && <Button type="button" variant="ghost" onClick={onCancel}>조합 설정 취소</Button>}
      </div>

      <section className={styles.section} aria-label="선택 항목">
        <div className={styles.toolbar}>
          <h4>선택 항목</h4>
          <div className={styles.actions}>
            {!axes.length && <Button type="button" variant="secondary" onClick={() => changeAxes(apparelAxes.map(makeAxis))}>의류 양식 사용</Button>}
            <Button type="button" variant="secondary" onClick={() => changeAxes([...axes, makeAxis()])}><Plus size={14} /> 항목 추가</Button>
          </div>
        </div>
        <p>항목 순서대로 고객에게 보여요. 마지막 항목의 값은 일괄 추가에서 여러 개 등록할 수 있어요.</p>
        {axes.map((axis, index) => <AxisEditor
          key={axis.id}
          axis={axis}
          index={index}
          total={axes.length}
          references={references.get(axis.id) ?? new Set()}
          onChange={(nextAxis) => onChange({ variantAxes: axes.map((item) => item.id === axis.id ? nextAxis : item) })}
          onMove={(direction) => moveAxis(index, direction)}
          onRemove={() => changeAxes(axes.filter((item) => item.id !== axis.id))}
        />)}
      </section>

      <section className={styles.section} aria-label="판매 조합">
        {axes.length > 0 && <div ref={bulkRef}>
          <BulkEditor key={axes.map((axis) => axis.id).join(",") + ":" + (copy?.revision ?? 0)} group={group} axes={axes} copy={copy?.batch} onChange={onChange} />
        </div>}

        {incomplete.length > 0 && axes.length > 0 && <details className={styles.details + " " + styles.unassigned} open>
          <summary><strong>선택 항목이 미지정된 조합 {incomplete.length}개</strong></summary>
          <div className={styles.detailsBody}>
            <p>각 기존 값에 맞는 항목을 지정해주세요. 연결한 조합의 추가금과 사용 상태는 유지돼요.</p>
            {incomplete.map((option) => <div className={styles.unassignedRow} key={option.id}>
              <strong>{option.label || "이름 없는 값"}{option.priceDelta > 0 && " · +" + option.priceDelta.toLocaleString("ko-KR") + "원"}</strong>
              <MappingFields axes={axes} mapping={option.variantValues ?? {}} fixedMapping={savedOptions.get(option.id)?.variantValues} onChange={(variantValues) => patchOptions([option.id], { variantValues })} />
              {!savedOptions.has(option.id) && <Button type="button" variant="ghost" onClick={() => onChange({ values: group.values.filter((item) => item.id !== option.id) })}>이 값 삭제</Button>}
            </div>)}
          </div>
        </details>}

        {batches.size > 0 && <div className={styles.toolbar}>
          <h4>등록한 조합 {group.values.length - incomplete.length}개</h4>
          <input type="search" aria-label="등록 조합 검색" placeholder="등록 조합 검색" value={filter} onChange={(event) => setFilter(event.target.value)} />
        </div>}
        {filter && visibleBatches.length === 0 && <p>일치하는 조합이 없어요.</p>}
        {visibleBatches.map(([key, batch]) => <CombinationBatch
          key={key}
          batch={batch}
          axes={axes}
          savedOptions={savedOptions}
          onPatch={patchOptions}
          onDeleteNew={(optionId) => onChange({ values: group.values.filter((option) => option.id !== optionId) })}
          onCopy={() => {
            setCopy((previous) => ({ revision: (previous?.revision ?? 0) + 1, batch }));
            bulkRef.current?.scrollIntoView?.({ block: "nearest" });
          }}
        />)}
      </section>
    </section>
  );
}
