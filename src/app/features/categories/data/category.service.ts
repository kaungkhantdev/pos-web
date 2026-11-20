import { inject, Service } from '@angular/core';
import { API_URL } from '../../../core/api/api.config';
import { StoreService } from '../../../core/store/store.service';

@Service()
export class CategoriesService {
  private api = inject(API_URL);
  private storeService = inject(StoreService);
  private storeId = this.storeService.storeId();


}
