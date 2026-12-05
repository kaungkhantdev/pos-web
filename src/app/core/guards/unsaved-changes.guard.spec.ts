import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { ConfirmService } from '../notify/confirm.service';
import { HasUnsavedChanges, unsavedChangesGuard } from './unsaved-changes.guard';

describe('unsavedChangesGuard', () => {
  const page = (dirty: boolean): HasUnsavedChanges => ({ hasUnsavedChanges: () => dirty });
  const executeGuard = (p: HasUnsavedChanges) =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(
        p,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('lets you leave a page with no unsaved changes', () => {
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask');
    expect(executeGuard(page(false))).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks before leaving a page with unsaved changes', async () => {
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(false);
    expect(await executeGuard(page(true))).toBe(false);
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Leave without saving?' }));
  });
});
