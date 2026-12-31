import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, finalize, map, Observable, of, switchMap, tap } from 'rxjs';

import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ApiError } from '../../../../core/api/api.types';
import { errorMessage } from '../../../../core/api/error-messages';
import { applyFieldErrors } from '../../../../core/api/form-errors';
import { UploadService } from '../../../../core/upload/upload.service';
import {
  Modifier,
  ModifierRequest,
  Product,
  ProductRequest,
  RecipeLine,
  StockLevel,
} from '../../data/product.model';
import { ProductService } from '../../data/product.service';
import { CategoriesService } from '../../../categories/data/category.service';
import { StationsService } from '../../../store/data/stations.service';
import { InventoryService } from '../../../inventory/data/inventory.service';

type Tab = 'items' | 'modifiers';
type StatusFilter = 'all' | 'available' | 'unavailable' | 'low';
type RecipeRow = FormGroup<{
  ingredientId: FormControl<number | null>;
  qty: FormControl<number | null>;
}>;

const PAGE_SIZE = 20;
const STATUSES: readonly StatusFilter[] = ['all', 'available', 'unavailable', 'low'];
/** pos-api AppConstants.ALLOWED_FORDER */
const IMAGE_FOLDER = 'product';

export interface CostSummary {
  /** cost of one: the typed cost (bought-in) or recipe amounts x ingredient cost; null = nothing to go on */
  cost: number | null;
  /** price − cost; null until both are known */
  profit: number | null;
  /** profit as a share of the price, 0–100 */
  margin: number | null;
  /** recipe lines whose ingredient has no cost yet */
  missing: number;
}

/** cost and margin of one item, from the form values */
export function costSummary(
  price: number | null,
  cost: number | null,
  missing = 0,
): CostSummary {
  // 4 decimals, like order_items.unit_cost, so 180 × 0.12 + 200 × 0.04 is 29.6, not 29.599999…
  if (cost != null) cost = Math.round(cost * 10000) / 10000;
  if (cost == null || price == null || price <= 0) return { cost, profit: null, margin: null, missing };
  const profit = Math.round((price - cost) * 10000) / 10000;
  return { cost, profit, margin: Math.round((profit / price) * 100), missing };
}

const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
];

/** keep in step with ProductServiceImpl.LOW_STOCK_AT in pos-api (the "low" filter) */
export const LOW_STOCK_AT = 5;
export const CRITICAL_STOCK_AT = 2;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export const STOCK_BADGE: Record<StockLevel, string> = {
  out: 'bg-red-50 text-red-500',
  critical: 'bg-red-50 text-red-500',
  low: 'bg-amber-50 text-amber-600',
  ok: 'bg-green-50 text-green-600',
};

function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return 'out';
  if (stock <= CRITICAL_STOCK_AT) return 'critical';
  if (stock <= LOW_STOCK_AT) return 'low';
  return 'ok';
}

/** the request that saves a modifier exactly as it is, plus any changes */
function toModifierRequest(m: Modifier, changes: Partial<ModifierRequest> = {}): ModifierRequest {
  return {
    ingredientId: m.ingredientId,
    name: m.name,
    priceDelta: m.priceDelta,
    ingredientQty: m.ingredientQty,
    isAvailable: m.isAvailable,
    ...changes,
  };
}

/** the request that saves a product exactly as it is, plus any changes */
function toRequest(p: Product, changes: Partial<ProductRequest> = {}): ProductRequest {
  return {
    categoryId: p.categoryId,
    stationId: p.stationId,
    sku: p.sku,
    barcode: p.barcode,
    name: p.name,
    description: p.description,
    price: p.price,
    costPrice: p.costPrice,
    imageUrl: p.imageUrl,
    isAvailable: p.isAvailable,
    isFavorite: p.isFavorite,
    trackStock: p.trackStock,
    openingStock: null,
    recipe: p.recipe.map((r) => ({ ingredientId: r.ingredientId, qty: r.qty })),
    modifierIds: p.modifiers.map((m) => m.id),
    ...changes,
  };
}

@Component({
  selector: 'app-products',
  imports: [ReactiveFormsModule, RouterLink, HeaderTools, Modal, BahtPipe],
  templateUrl: './products.html',
  host: { class: 'block' },
})
export class Products {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder).nonNullable;
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private productService = inject(ProductService);
  private uploadService = inject(UploadService);
  private categoryService = inject(CategoriesService);
  private stationService = inject(StationsService);
  private ingredientService = inject(InventoryService);

  categories = toSignal(this.categoryService.options(), { initialValue: [] });
  stations = toSignal(this.stationService.options(), { initialValue: [] });
  ingredients = toSignal(this.ingredientService.options(), { initialValue: [] });
  private ingredientById = computed(() => new Map(this.ingredients().map((i) => [i.id, i])));

  stockBadge = STOCK_BADGE;
  stockLevel = stockLevel;

  tab = signal<Tab>('items');

  // ---------- URL = source of truth: /products?q=pad&category=2&station=1&status=low&page=2 ----------
  private queryParams = toSignal(this.route.queryParamMap, { requireSync: true });

  /** what the list shows; page is 1-based in the URL, 0-based for the API */
  readonly query = computed(() => {
    const p = this.queryParams();
    const status = p.get('status') as StatusFilter | null;
    return {
      search: p.get('q') ?? '',
      categoryId: Number(p.get('category')) || null,
      stationId: Number(p.get('station')) || null,
      status: status && STATUSES.includes(status) ? status : ('all' as StatusFilter),
      page: Math.max(0, (Number(p.get('page')) || 1) - 1),
    };
  });

  // ---------- Data ----------
  /** reloads by itself when the query changes; a newer query cancels the older request */
  readonly list = rxResource({
    params: () => this.query(),
    stream: ({ params }) =>
      this.productService.list({
        page: params.page,
        size: PAGE_SIZE,
        search: params.search || undefined,
        categoryId: params.categoryId ?? undefined,
        stationId: params.stationId ?? undefined,
        available:
          params.status === 'available' ? true : params.status === 'unavailable' ? false : undefined,
        lowStock: params.status === 'low' || undefined,
      }),
  });

  readonly rows = computed(() => (this.list.hasValue() ? this.list.value().items : []));
  readonly pagination = computed(() => (this.list.hasValue() ? this.list.value().pagination : null));
  readonly loading = this.list.isLoading;

  readonly categoryFilter = computed(() => this.query().categoryId);
  readonly stationFilter = computed(() => this.query().stationId);
  readonly status = computed(() => this.query().status);
  /** a search or any filter is on */
  readonly hasFilters = computed(() => {
    const q = this.query();
    return !!q.search || q.categoryId !== null || q.stationId !== null || q.status !== 'all';
  });

  // ---------- Search ----------
  readonly searchControl = new FormControl(this.query().search, { nonNullable: true });

  /** typing → wait 300ms → update ?q= (the list reloads from the URL) */
  private searchToUrl = this.searchControl.valueChanges
    .pipe(
      map((v) => v.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    )
    .subscribe((q) => this.setQuery({ q: q || null, page: null }, true));

  // ---------- Filters ----------
  filterOpen = signal(false);
  statusOptions: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All items' },
    { value: 'available', label: 'Available' },
    { value: 'unavailable', label: 'Unavailable' },
    { value: 'low', label: 'Low / out of stock' },
  ];

  onCategory(v: string) {
    this.setQuery({ category: v || null, page: null });
  }

  onStation(v: string) {
    this.setQuery({ station: v || null, page: null });
  }

  setStatus(v: StatusFilter) {
    this.filterOpen.set(false);
    this.setQuery({ status: v === 'all' ? null : v, page: null });
  }

  // ---------- Paging ----------
  /** 0-based page; the first page has no ?page= */
  goToPage(page: number) {
    return this.setQuery({ page: page > 0 ? page + 1 : null });
  }

  /** replaceUrl while typing, so every keystroke isn't a history entry */
  private setQuery(params: Params, replaceUrl = false) {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  tone(p: Product) {
    return TONES[(p.id - 1) % TONES.length];
  }

  stockText(p: Product) {
    const level = stockLevel(p.stockQty);
    if (level === 'out') return 'Out of stock';
    return level === 'ok' ? `${p.stockQty} in stock` : `${p.stockQty} left`;
  }

  /** g, ml or pcs of a recipe ingredient */
  unit(ingredientId: number | null) {
    return ingredientId === null ? '' : (this.ingredientById().get(ingredientId)?.unit ?? '');
  }

  // ---------- Quick availability toggle (86 an item) ----------
  toggleAvailable(p: Product) {
    const isAvailable = !p.isAvailable;
    this.productService.update(p.id, toRequest(p, { isAvailable })).subscribe({
      next: () => {
        isAvailable
          ? this.toast.success('Back on the menu', `${p.name} is available again.`)
          : this.toast.warning('Marked unavailable', `${p.name} is hidden from the POS menu.`);
        this.list.reload();
      },
      error: (e) => this.toast.error('Item not updated', errorMessage(e)),
    });
  }

  // ---------- Create / edit item ----------
  formOpen = signal(false);
  editing = signal<Product | null>(null);
  saving = signal(false);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    sku: ['', Validators.pattern(/^[A-Za-z0-9-]{3,20}$/)],
    barcode: ['', Validators.pattern(/^\d{8,14}$/)],
    categoryId: this.fb.control<number | null>(null, Validators.required),
    stationId: this.fb.control<number | null>(null, Validators.required),
    price: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    trackStock: [false],
    stock: this.fb.control<number | null>(0, [
      Validators.required,
      Validators.min(0),
      Validators.pattern(/^\d+$/),
    ]),
    /** bought-in only; made items get their cost from the recipe */
    costPrice: this.fb.control<number | null>(null, Validators.min(0)),
    recipe: this.fb.array<RecipeRow>([]),
    available: [true],
  });

  get recipeRows() {
    return this.form.controls.recipe;
  }

  /** mirrors the Track stock switch so the template can show recipe or stock */
  trackStock = signal(false);

  private formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** live "Cost each … · Profit … · margin" under the stock / recipe part of the form */
  cost = computed(() => {
    const v = this.formValue();
    const price = v.price ?? null;
    if (v.trackStock) return costSummary(price, v.costPrice ?? null);
    const byId = this.ingredientById();
    let total = 0;
    let lines = 0;
    let missing = 0;
    for (const r of v.recipe ?? []) {
      if (r.ingredientId == null || !r.qty || r.qty <= 0) continue;
      const unitCost = byId.get(r.ingredientId)?.costPerUnit ?? 0;
      if (!unitCost) missing++;
      total += r.qty * unitCost;
      lines++;
    }
    return costSummary(price, lines ? total : null, missing);
  });

  constructor() {
    this.form.controls.trackStock.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((on) => this.trackStock.set(on));
    this.loadModifiers();
  }

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  private recipeRow(line?: RecipeLine): RecipeRow {
    return this.fb.group({
      ingredientId: this.fb.control<number | null>(line?.ingredientId ?? null, Validators.required),
      qty: this.fb.control<number | null>(line?.qty ?? null, [
        Validators.required,
        Validators.min(0.001),
      ]),
    });
  }

  addRecipeRow() {
    this.recipeRows.push(this.recipeRow());
  }

  removeRecipeRow(i: number) {
    this.recipeRows.removeAt(i);
  }

  /** ingredients not already used in another recipe row (the API rejects duplicates) */
  ingredientChoices(i: number) {
    const taken = new Set(
      this.recipeRows.controls.filter((_, j) => j !== i).map((r) => r.controls.ingredientId.value),
    );
    return this.ingredients().filter((x) => !taken.has(x.id));
  }

  openCreate() {
    this.editing.set(null);
    this.form.reset({
      name: '',
      sku: '',
      barcode: '',
      categoryId: this.categoryFilter(),
      stationId: this.stations()[0]?.id ?? null,
      price: null,
      trackStock: false,
      stock: 0,
      costPrice: null,
      available: true,
    });
    this.setRecipe([]);
    this.resetExtras([], null);
    this.formOpen.set(true);
  }

  openEdit(p: Product) {
    this.editing.set(p);
    this.form.reset({
      name: p.name,
      sku: p.sku ?? '',
      barcode: p.barcode ?? '',
      categoryId: p.categoryId,
      stationId: p.stationId,
      price: p.price,
      trackStock: p.trackStock,
      stock: p.stockQty,
      costPrice: p.costPrice,
      available: p.isAvailable,
    });
    this.setRecipe(p.recipe);
    this.resetExtras(
      p.modifiers.map((m) => m.id),
      p.imageUrl,
    );
    this.formOpen.set(true);
  }

  private setRecipe(lines: RecipeLine[]) {
    this.recipeRows.clear();
    // a new item starts with one empty row to fill in
    for (const line of lines.length ? lines : [undefined]) this.recipeRows.push(this.recipeRow(line));
  }

  private resetExtras(modifierIds: number[], image: string | null) {
    this.selectedMods.set([...modifierIds]);
    this.imagePreview.set(image);
    this.imageFile = null;
  }

  save() {
    if (this.saving()) return;
    const raw = this.form.getRawValue();
    // only the part that applies counts: recipe for made items, stock for bought-in ones
    const recipeLines = raw.recipe.filter((r) => r.ingredientId !== null || r.qty !== null);
    const recipeBad =
      !raw.trackStock &&
      this.recipeRows.controls.some(
        (r) => (r.value.ingredientId !== null || r.value.qty !== null) && r.invalid,
      );
    const current = this.editing();
    // opening stock is only sent when the item starts tracking stock; after that it changes through Inventory
    const sendsOpeningStock = raw.trackStock && !current?.trackStock;
    const stockBad =
      raw.trackStock &&
      ((sendsOpeningStock && this.form.controls.stock.invalid) ||
        this.form.controls.costPrice.invalid);
    const rest = ['name', 'sku', 'barcode', 'categoryId', 'stationId', 'price'] as const;

    if (rest.some((k) => this.form.controls[k].invalid) || recipeBad || stockBad) {
      this.form.markAllAsTouched();
      return;
    }

    const sku = raw.sku.trim().toUpperCase();
    const barcode = raw.barcode.trim();
    const request: Omit<ProductRequest, 'imageUrl'> = {
      categoryId: raw.categoryId!,
      stationId: raw.stationId!,
      // empty → null, so items without a code don't clash on the store's unique code
      sku: sku || null,
      barcode: barcode || null,
      name: raw.name.trim(),
      // not on this form yet: keep what the item has
      description: current?.description ?? null,
      isFavorite: current?.isFavorite ?? false,
      price: raw.price!,
      costPrice: raw.trackStock ? raw.costPrice : null,
      isAvailable: raw.available,
      trackStock: raw.trackStock,
      openingStock: sendsOpeningStock ? (raw.stock ?? 0) : null,
      recipe: raw.trackStock
        ? []
        : recipeLines.map((r) => ({ ingredientId: r.ingredientId!, qty: r.qty! })),
      modifierIds: this.selectedMods(),
    };

    this.saving.set(true);
    this.imageUrl()
      .pipe(
        switchMap((imageUrl) =>
          current
            ? this.productService.update(current.id, { ...request, imageUrl })
            : this.productService.create({ ...request, imageUrl }),
        ),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (saved) => {
          current
            ? this.toast.success('Changes saved', `${saved.name} has been updated.`)
            : this.toast.success('Item created', `${saved.name} is now on the menu.`);
          this.formOpen.set(false);
          this.list.reload();
        },
        error: (e) => this.onSaveError(e),
      });
  }

  /**
   * The photo URL to save: uploads a newly picked photo first, otherwise the current URL (or null when removed).
   * After an upload the URL replaces the file, so a retry after a failed save doesn't upload it again.
   */
  private imageUrl(): Observable<string | null> {
    const file = this.imageFile;
    if (!file) return of(this.imagePreview());
    return this.uploadService.uploadImage({ folder: IMAGE_FOLDER, file }).pipe(
      map(({ url }) => url),
      tap((url) => {
        this.imageFile = null;
        this.imagePreview.set(url);
      }),
    );
  }

  private onSaveError(e: unknown) {
    if (e instanceof ApiError && e.code === 'PRODUCT_SKU_EXISTS') {
      this.form.controls.sku.setErrors({ duplicate: true });
      this.form.controls.sku.markAsTouched();
    }
    applyFieldErrors(this.form, e);
    this.toast.error('Item not saved', errorMessage(e));
  }

  // ---------- Photo ----------
  /** a data: URL while a new photo waits to be uploaded, otherwise the saved photo URL */
  imagePreview = signal<string | null>(null);
  imageFile: File | null = null;

  onImage(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // allow picking the same file again
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.toast.error('Wrong file type', 'Use a PNG, JPG or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.toast.error('Image too large', 'Choose a photo up to 2 MB.');
      return;
    }
    this.imageFile = file;
    const reader = new FileReader();
    reader.onload = () => this.imagePreview.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  removeImage() {
    this.imageFile = null;
    this.imagePreview.set(null);
  }

  // ---------- Modifiers offered on this item ----------
  selectedMods = signal<number[]>([]);
  modifierById = computed(() => new Map(this.modifierList().map((m) => [m.id, m])));
  modChoices = computed(() => {
    const picked = new Set(this.selectedMods());
    return this.modifierList().filter((m) => !picked.has(m.id));
  });

  addSelectedMod(v: string) {
    const id = Number(v);
    if (id && !this.selectedMods().includes(id)) this.selectedMods.update((l) => [...l, id]);
  }

  removeSelectedMod(id: number) {
    this.selectedMods.update((list) => list.filter((x) => x !== id));
  }

  // ---------- Delete item ----------
  async remove(p: Product) {
    const ok = await this.confirm.ask({
      title: 'Delete menu item?',
      message: `Are you sure you want to delete ${p.name}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;

    this.productService.delete(p.id).subscribe({
      next: () => {
        this.toast.success('Item deleted', `${p.name} has been removed from the menu.`);
        // the last item on a page: go back one page instead of showing an empty one
        const page = this.pagination();
        if (page && page.page > 0 && this.rows().length === 1) this.goToPage(page.page - 1);
        else this.list.reload();
      },
      error: (e) => this.toast.error('Item not deleted', errorMessage(e)),
    });
  }

  // =================== Modifiers tab ===================
  modifierList = signal<Modifier[]>([]);

  private loadModifiers() {
    this.productService
      .modifiers()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (list) => this.modifierList.set(list),
        error: (e) => this.toast.error('Modifiers not loaded', errorMessage(e)),
      });
  }

  modSearch = signal('');
  modRows = computed(() => {
    const q = this.modSearch().trim().toLowerCase();
    return this.modifierList().filter((m) => !q || m.name.toLowerCase().includes(q));
  });

  /** how many menu items offer this modifier */
  modUsage = computed(() => {
    const counts = new Map<number, number>();
    // TODO: needs a usage count from the API; the items list is paged, so it can't be counted here
    return counts;
  });

  /** puts a saved modifier into the list, kept in name order like the API returns it */
  private upsertModifier(saved: Modifier) {
    this.modifierList.update((list) =>
      [...list.filter((x) => x.id !== saved.id), saved].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );
  }

  toggleModifier(m: Modifier) {
    const isAvailable = !m.isAvailable;
    // the switch moves straight away; it goes back if the save fails
    this.modifierList.update((list) => list.map((x) => (x.id === m.id ? { ...x, isAvailable } : x)));
    this.productService.updateModifier(m.id, toModifierRequest(m, { isAvailable })).subscribe({
      next: (saved) => {
        this.upsertModifier(saved);
        isAvailable
          ? this.toast.success('Modifier available', `${m.name} can be added to orders again.`)
          : this.toast.warning('Modifier unavailable', `${m.name} is hidden on the POS.`);
      },
      error: (e) => {
        this.upsertModifier(m);
        this.toast.error('Modifier not updated', errorMessage(e));
      },
    });
  }

  modFormOpen = signal(false);
  editingMod = signal<Modifier | null>(null);

  modForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(40)]],
    priceDelta: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
    ingredientId: this.fb.control<number | null>(null),
    ingredientQty: this.fb.control<number | null>({ value: null, disabled: true }, [
      Validators.required,
      Validators.min(0.01),
    ]),
    available: [true],
  });

  /** the amount only applies when the modifier uses an inventory */
  modIngredient = signal<number | null>(null);

  private syncModQty(id: number | null) {
    this.modIngredient.set(id);
    const qty = this.modForm.controls.ingredientQty;
    if (id === null) {
      qty.setValue(null);
      qty.disable();
    } else {
      qty.enable();
    }
  }

  onModIngredient() {
    this.syncModQty(this.modForm.controls.ingredientId.value);
  }

  openModCreate() {
    this.editingMod.set(null);
    this.modForm.reset({
      name: '',
      priceDelta: 0,
      ingredientId: null,
      ingredientQty: null,
      available: true,
    });
    this.syncModQty(null);
    this.modFormOpen.set(true);
  }

  openModEdit(m: Modifier) {
    this.editingMod.set(m);
    this.modForm.reset({
      name: m.name,
      priceDelta: m.priceDelta,
      ingredientId: m.ingredientId,
      ingredientQty: m.ingredientQty,
      available: m.isAvailable,
    });
    this.syncModQty(m.ingredientId);
    this.modFormOpen.set(true);
  }

  modSaving = signal(false);

  saveModifier() {
    if (this.modSaving()) return;
    if (this.modForm.invalid) {
      this.modForm.markAllAsTouched();
      return;
    }
    const raw = this.modForm.getRawValue();
    const request: ModifierRequest = {
      name: raw.name.trim(),
      priceDelta: raw.priceDelta!,
      ingredientId: raw.ingredientId,
      ingredientQty: raw.ingredientId === null ? null : raw.ingredientQty,
      isAvailable: raw.available,
    };
    const current = this.editingMod();
    const others = this.modifierList().filter((m) => m.id !== current?.id);
    if (others.some((m) => m.name.toLowerCase() === request.name.toLowerCase())) {
      this.modForm.controls.name.setErrors({ duplicate: true });
      return;
    }

    this.modSaving.set(true);
    (current
      ? this.productService.updateModifier(current.id, request)
      : this.productService.createModifier(request)
    )
      .pipe(finalize(() => this.modSaving.set(false)))
      .subscribe({
        next: (saved) => {
          this.upsertModifier(saved);
          current
            ? this.toast.success('Changes saved', `${saved.name} has been updated.`)
            : this.toast.success('Modifier created', `${saved.name} can now be added to menu items.`);
          this.modFormOpen.set(false);
        },
        error: (e) => {
          applyFieldErrors(this.modForm, e);
          this.toast.error('Modifier not saved', errorMessage(e));
        },
      });
  }

  async removeModifier(m: Modifier) {
    const used = this.modUsage().get(m.id) ?? 0;
    const ok = await this.confirm.ask({
      title: 'Delete modifier?',
      message: used
        ? `${m.name} is offered on ${used} menu item${used > 1 ? 's' : ''}. It will be removed from them. This action cannot be undone.`
        : `Are you sure you want to delete ${m.name}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    this.productService.deleteModifier(m.id).subscribe({
      next: () => {
        this.modifierList.update((list) => list.filter((x) => x.id !== m.id));
        this.selectedMods.update((ids) => ids.filter((id) => id !== m.id));
        this.toast.success('Modifier deleted', `${m.name} has been removed.`);
      },
      // e.g. MODIFIER_IN_USE: past orders still point at it
      error: (e) => this.toast.error('Modifier not deleted', errorMessage(e)),
    });
  }
}
