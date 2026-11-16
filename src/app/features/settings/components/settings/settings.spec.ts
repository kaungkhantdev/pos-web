import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Settings } from './settings';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { PrintingStore } from '../../data/printing.store';

describe('Settings', () => {
  let component: Settings;
  let fixture: ComponentFixture<Settings>;
  let store: PrintingStore;
  let confirm: ConfirmService;
  let toast: ToastService;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends Element = HTMLElement>(s: string) => el().querySelector<T>(s);
  const qa = <T extends Element = HTMLElement>(s: string) => [...el().querySelectorAll<T>(s)];
  const button = (label: string) =>
    qa<HTMLButtonElement>('button').find((b) => b.textContent?.trim() === label)!;
  const byLabel = (label: string) =>
    qa<HTMLButtonElement>('button').find((b) => b.getAttribute('aria-label') === label)!;
  const type = (sel: string, value: string) => {
    const i = q<HTMLInputElement>(sel)!;
    i.value = value;
    i.dispatchEvent(new Event('input'));
  };
  const choose = (sel: string, label: string) => {
    const s = q<HTMLSelectElement>(sel)!;
    s.selectedIndex = [...s.options].findIndex((o) => o.textContent?.trim() === label);
    s.dispatchEvent(new Event('change'));
  };
  const stable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Settings],
    }).compileComponents();

    fixture = TestBed.createComponent(Settings);
    component = fixture.componentInstance;
    store = TestBed.inject(PrintingStore);
    confirm = TestBed.inject(ConfirmService);
    toast = TestBed.inject(ToastService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('lists printers and stations, and offers them as receipt printers', () => {
    expect(qa('[data-printer]').length).toBe(3);
    expect(qa('[data-station]').length).toBe(2);
    const options = qa<HTMLOptionElement>('#pReceipt option').map((o) => o.textContent?.trim());
    expect(options).toEqual([
      'EPSON TM-T88VI (Counter)',
      'EPSON TM-U220 (Kitchen)',
      'Star SM-L200 (Bar)',
      'Save as PDF',
    ]);
    expect(q('#pKitchen')).toBeNull(); // each station picks its own printer now
  });

  it('shows IP and port only for network printers, and adds one', async () => {
    button('Add printer').click();
    await stable();
    expect(q('#prIp')).not.toBeNull();
    expect(q('#prPort')).not.toBeNull();

    choose('#prConn', 'USB');
    await stable();
    expect(q('#prIp')).toBeNull();
    expect(q('#prPort')).toBeNull();

    choose('#prConn', 'Network (LAN / Wi-Fi)');
    await stable();
    type('#prName', 'Star TSP143 (Front)');
    type('#prIp', '192.168.1.99');
    await stable();
    button('Add Printer').click();
    await stable();

    expect(store.printers().length).toBe(4);
    expect(el().textContent).toContain('Network · 192.168.1.99:9100 · 80 mm');
  });

  it('needs a valid IP for network printers', async () => {
    button('Add printer').click();
    await stable();
    type('#prName', 'Back office');
    type('#prIp', '999.1.1');
    await stable();
    button('Add Printer').click();
    await stable();
    expect(store.printers().length).toBe(3);
    expect(el().textContent).toContain('Use an address like 192.168.1.40.');
  });

  it('warns when a test page goes to an offline printer', () => {
    const error = vi.spyOn(toast, 'error');
    const info = vi.spyOn(toast, 'info');
    byLabel('Print test page on Star SM-L200 (Bar)').click();
    expect(error).toHaveBeenCalledWith('Printer offline', expect.stringContaining('Star SM-L200'));
    byLabel('Print test page on EPSON TM-T88VI (Counter)').click();
    expect(info).toHaveBeenCalledWith('Test page sent', expect.any(String));
  });

  it('deletes a printer after confirming, and its station becomes display only', async () => {
    byLabel('Delete Star SM-L200 (Bar)').click();
    await stable();
    expect(confirm.current()?.title).toBe('Delete printer?');
    confirm.done(true);
    await stable();

    expect(store.printers().some((p) => p.id === 'star-l200')).toBe(false);
    await stable();
    const bar = qa('[data-station]').find((s) => s.textContent?.includes('Bar'))!;
    expect(bar.querySelector('[data-prints-to]')?.textContent).toContain('Display only');
  });

  it("won't delete the receipt printer", async () => {
    const error = vi.spyOn(toast, 'error');
    byLabel('Delete EPSON TM-T88VI (Counter)').click();
    await stable();
    expect(confirm.current()).toBeNull();
    expect(error).toHaveBeenCalledWith('Printer in use', expect.any(String));
  });

  it('saves a station as display only', async () => {
    button('Add station').click();
    await stable();
    type('#stName', 'Dessert');
    choose('#stPrinter', 'Display only (no printer)');
    await stable();
    button('Add Station').click();
    await stable();

    const added = store.stations().find((s) => s.name === 'Dessert')!;
    expect(added.printerId).toBeNull();
    const row = qa('[data-station]').find((s) => s.textContent?.includes('Dessert'))!;
    expect(row.querySelector('[data-prints-to]')?.textContent).toContain('Display only');
  });

  it("printer and station changes don't make the settings form dirty", async () => {
    byLabel('Edit EPSON TM-U220 (Kitchen)').click();
    await stable();
    type('#prName', 'EPSON TM-U220 (Hot line)');
    await stable();
    button('Save Changes').click();
    await stable();

    byLabel('Delete Bar station').click();
    await stable();
    confirm.done(true);
    await stable();

    expect(store.printers().some((p) => p.name === 'EPSON TM-U220 (Hot line)')).toBe(true);
    expect(component.hasUnsavedChanges()).toBe(false);
    expect(el().textContent).not.toContain('Unsaved changes');
  });

  it('turns off kitchen auto-print when no station has a printer', async () => {
    for (const s of store.stations()) store.saveStation({ ...s, printerId: null });
    await stable();
    expect(component.form.controls.printer.controls.autoKitchen.disabled).toBe(true);
    expect(el().textContent).toContain('Give a station a ticket printer to use this');
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('takes the receipt paper size from the chosen printer', async () => {
    choose('#pReceipt', 'Star SM-L200 (Bar)');
    await stable();
    expect(component.form.controls.printer.controls.paper.value).toBe('58mm');
    expect(component.hasUnsavedChanges()).toBe(true); // picking a printer is a settings change
  });
});
