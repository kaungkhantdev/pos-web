import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { AuditAction, AuditLog, Permission, StaffUser, UserStatus } from './user.modal';

/** pos-api StaffUserResponse */
interface ApiStaff {
  id: number;
  name: string;
  username: string;
  email: string;
  roleIds: number[];
  status: UserStatus;
  lockedUntil: string | null;
  failedAttempts: number;
  lastLoginAt: string | null;
}

/** pos-api RoleResponse */
export interface ApiRole {
  id: number;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  staffCount: number;
}

/** pos-api AuditLogResponse */
interface ApiAuditLog {
  id: number;
  at: string;
  actorId: number | null;
  actor: string | null;
  action: AuditAction;
  targetType: string | null;
  target: string | null;
  success: boolean;
  ip: string | null;
  userAgent: string | null;
  detail: string | null;
}

export interface StaffRequest {
  name: string;
  username: string;
  email: string;
  roleId: number;
  /** new staff only */
  password?: string;
}

const toStaff = (u: ApiStaff): StaffUser => ({
  ...u,
  lockedUntil: u.lockedUntil ? new Date(u.lockedUntil) : null,
  lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt) : null,
});

const toLog = (l: ApiAuditLog): AuditLog => ({
  id: l.id,
  at: new Date(l.at),
  actor: l.actor ?? 'Unknown user',
  action: l.action,
  targetType: l.targetType ?? undefined,
  target: l.target ?? undefined,
  success: l.success,
  ip: l.ip ?? '',
  userAgent: l.userAgent ?? '',
  detail: l.detail ?? '',
});

/** Staff, Roles and Activity log (flowchart 12) */
@Service()
export class StaffService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  private get storeId() {
    return this.storeService.storeId();
  }

  // ---------- Staff ----------
  staff(): Observable<StaffUser[]> {
    return this.http
      .get<ApiResponse<ApiStaff[]>>(`${this.api}/users`, { params: { storeId: this.storeId } })
      .pipe(map(({ data }) => data.map(toStaff)));
  }

  create(req: StaffRequest): Observable<StaffUser> {
    return this.http
      .post<ApiResponse<ApiStaff>>(`${this.api}/users`, { ...req, storeId: this.storeId })
      .pipe(map(({ data }) => toStaff(data)));
  }

  update(id: number, req: StaffRequest): Observable<StaffUser> {
    return this.http
      .put<ApiResponse<ApiStaff>>(`${this.api}/users/${id}`, {
        ...req,
        password: null,
        storeId: this.storeId,
      })
      .pipe(map(({ data }) => toStaff(data)));
  }

  resetPassword(id: number, password: string): Observable<StaffUser> {
    return this.action(`${id}/reset-password`, { password });
  }

  unlock(id: number): Observable<StaffUser> {
    return this.action(`${id}/unlock`, {});
  }

  disable(id: number): Observable<StaffUser> {
    return this.action(`${id}/disable`, {});
  }

  enable(id: number): Observable<StaffUser> {
    return this.action(`${id}/enable`, {});
  }

  /** takes away their access to this store */
  remove(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/users/${id}`, { params: { storeId: this.storeId } })
      .pipe(map(() => undefined));
  }

  private action(path: string, body: unknown): Observable<StaffUser> {
    return this.http
      .post<ApiResponse<ApiStaff>>(`${this.api}/users/${path}`, body, {
        params: { storeId: this.storeId },
      })
      .pipe(map(({ data }) => toStaff(data)));
  }

  // ---------- Roles ----------
  permissions(): Observable<Permission[]> {
    return this.http
      .get<ApiResponse<{ id: number; name: string; resource: string; description: string }[]>>(
        `${this.api}/permissions`,
      )
      .pipe(
        map(({ data }) =>
          data.map((p) => ({ id: p.name, group: p.resource, label: p.description })),
        ),
      );
  }

  roles(): Observable<ApiRole[]> {
    return this.http
      .get<ApiResponse<ApiRole[]>>(`${this.api}/roles`, { params: { storeId: this.storeId } })
      .pipe(map(({ data }) => data));
  }

  createRole(name: string, description: string, permissions: string[]): Observable<ApiRole> {
    return this.http
      .post<ApiResponse<ApiRole>>(
        `${this.api}/roles`,
        { name, description, permissions },
        { params: { storeId: this.storeId } },
      )
      .pipe(map(({ data }) => data));
  }

  updateRole(
    id: number,
    name: string,
    description: string,
    permissions: string[],
  ): Observable<ApiRole> {
    return this.http
      .put<ApiResponse<ApiRole>>(
        `${this.api}/roles/${id}`,
        { name, description, permissions },
        { params: { storeId: this.storeId } },
      )
      .pipe(map(({ data }) => data));
  }

  deleteRole(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/roles/${id}`)
      .pipe(map(() => undefined));
  }

  // ---------- Activity log ----------
  /** the newest entries; the screen filters them */
  auditLogs(size = 200): Observable<AuditLog[]> {
    return this.http
      .get<ApiResponse<ApiAuditLog[]>>(`${this.api}/audit-logs`, { params: { page: 0, size } })
      .pipe(map(({ data }) => data.map(toLog)));
  }
}
