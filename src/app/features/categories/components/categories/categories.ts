import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged, finalize, map } from 'rxjs';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { Category, CategoryStatus } from '../../data/category.modal';
import { CategoriesService } from '../../data/category.service';

type StatusFilter = 'all' | CategoryStatus;

const PAGE_SIZE = 20;
const STATUSES: readonly StatusFilter[] = ['all', 'active', 'inactive'];
const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
  'bg-green-50 text-green-600',
];

@Component({
  selector: 'app-categories',
  imports: [ReactiveFormsModule, DatePipe, HeaderTools, Modal],
  templateUrl: './categories.html',
  host: { class: 'block' },
})
export class Categories {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private categoryService = inject(CategoriesService);

  // ---------- URL = source of truth: /categories?q=sushi&status=active&page=2 ----------
  private queryParams = toSignal(this.route.queryParamMap, { requireSync: true });

  /** what the list shows; page is 1-based in the URL, 0-based for the API */
  readonly query = computed(() => {
    const p = this.queryParams();
    const status = p.get('status') as StatusFilter | null;
    return {
      search: p.get('q') ?? '',
      status: status && STATUSES.includes(status) ? status : ('all' as StatusFilter),
      page: Math.max(0, (Number(p.get('page')) || 1) - 1),
    };
  });

  // ---------- Data ----------
  /** reloads by itself when the query changes; a newer query cancels the older request */
  readonly list = rxResource({
    params: () => this.query(),
    stream: ({ params }) =>
      this.categoryService.list({
        page: params.page,
        size: PAGE_SIZE,
        search: params.search || undefined,
        status: params.status === 'all' ? undefined : params.status,
      }),
  });

  readonly categories = computed(() => (this.list.hasValue() ? this.list.value().items : []));
  readonly pagination = computed(() => (this.list.hasValue() ? this.list.value().pagination : null));
  readonly loading = this.list.isLoading;
  /** a search or status filter is on */
  readonly filtered = computed(() => !!this.query().search || this.query().status !== 'all');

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

  // ---------- Status filter ----------
  filterOpen = signal(false);
  statusOptions: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All statuses' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
  ];

  setStatus(value: StatusFilter) {
    this.filterOpen.set(false);
    this.setQuery({ status: value === 'all' ? null : value, page: null });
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

  // ---------- Avatar ----------
  /** "M", or "De" when an earlier category already uses "D" */
  initials = computed(() => {
    const used = new Set<string>();
    const labels = new Map<number, string>();
    for (const c of this.categories()) {
      const one = c.name.charAt(0).toUpperCase();
      labels.set(c.id, used.has(one) ? one + c.name.charAt(1).toLowerCase() : one);
      used.add(one);
    }
    return labels;
  });

  tone(c: Category) {
    return TONES[(c.id - 1) % TONES.length];
  }

  // ---------- Create / edit ----------
  formOpen = signal(false);
  editing = signal<Category | null>(null);
  saving = signal(false);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(50)]],
    description: ['', Validators.maxLength(200)],
    sortOrder: this.fb.control(0, [Validators.required, Validators.min(0)]),
    isActive: [true],
  });

  openCreate() {
    this.editing.set(null);
    this.form.reset({ name: '', description: '', sortOrder: 0, isActive: true });
    this.formOpen.set(true);
  }

  openEdit(c: Category) {
    this.editing.set(c);
    this.form.reset({
      name: c.name,
      description: c.description ?? '',
      sortOrder: c.sortOrder ?? 0,
      isActive: c.isActive,
    });
    this.formOpen.set(true);
  }

  /** only checks the page on screen; the server must enforce unique names */
  isDuplicate(name: string) {
    const n = name.trim().toLowerCase();
    return this.categories().some((c) => c.name.toLowerCase() === n && c.id !== this.editing()?.id);
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = { ...this.form.getRawValue(), name: this.form.controls.name.value.trim() };
    if (this.isDuplicate(value.name)) {
      this.form.controls.name.setErrors({ duplicate: true });
      return;
    }

    const current = this.editing();
    const request = current
      ? this.categoryService.update(current.id, value)
      : this.categoryService.create(value);

    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toast.success(
          current ? 'Category updated' : 'Category created',
          `${value.name} is ready to use.`,
        );
        this.formOpen.set(false);
        this.list.reload();
      },
      error: (e) => this.toast.error('Category not saved', errorMessage(e)),
    });
  }

  // ---------- Delete ----------
  async remove(c: Category) {
    const ok = await this.confirm.ask({
      title: 'Delete category?',
      message: `Are you sure you want to delete ${c.name}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;

    this.categoryService.delete(c.id).subscribe({
      next: () => {
        this.toast.success('Category deleted', `${c.name} has been removed.`);
        this.list.reload();
      },
      error: (e) => this.toast.error('Category not deleted', errorMessage(e)),
    });
  }
}
