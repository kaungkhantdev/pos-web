import { Component } from '@angular/core';

@Component({
  selector: 'app-no-access',
  template: `
    <div class="p-6 max-w-md mx-auto text-center mt-24">
      <span
        class="w-14 h-14 rounded-2xl bg-white text-gray-400 inline-flex items-center justify-center mb-4"
      >
        <i class="hgi-stroke hgi-user-multiple-02 text-2xl" aria-hidden="true"></i>
      </span>
      <h1 class="text-xl font-semibold text-gray-900">You don't have access to any screen yet</h1>
      <p class="text-[15px] text-gray-500 mt-2">
        Ask a manager to give your role access, then reload this page.
      </p>
    </div>
  `,
  host: { class: 'block' },
})
export class NoAccess {}
