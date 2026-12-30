import api from './api';
import type { Child } from '@/types';

interface GetChildrenParams {
    status?: string;
    activeOnDate?: string;
    search?: string;
    tenantId?: number;
    educatorId?: string | number;
}

interface ChildrenResponse {
    children: Child[];
    total: number;
}



export interface CenterEducator {
    id: number;
    full_name: string;
    first_name: string;
    last_name: string;
    tenant_id?: number;
    tenant_name?: string | null;
    assigned_count: number;
    max_per_educator: number;
    has_quota: boolean;
}

export interface EducatorsResponse {
    educators: CenterEducator[];
    max_children_per_educator: number;
}

export const childrenService = {
    async getEducators(tenantId?: number): Promise<EducatorsResponse> {
        const url = tenantId ? `/api/children/educators?tenant_id=${tenantId}` : '/api/children/educators';
        const { data } = await api.get<EducatorsResponse>(url);
        return data;
    },

    async getAll(params?: GetChildrenParams): Promise<Child[]> {
        const queryParams = new URLSearchParams();
        if (params?.status) queryParams.append('status', params.status);
        if (params?.activeOnDate) queryParams.append('active_on_date', params.activeOnDate);
        if (params?.search) queryParams.append('search', params.search);
        if (params?.tenantId) queryParams.append('tenant_id', params.tenantId.toString());
        if (params?.educatorId) queryParams.append('educator_id', params.educatorId.toString());

        const url = queryParams.toString()
            ? `/api/children?${queryParams.toString()}`
            : '/api/children';

        const { data } = await api.get<ChildrenResponse>(url);
        return data.children;
    },

    async getById(id: number): Promise<{
        child: Child;
        family: any;
        representatives: any[];
        last_vulnerability?: any;
        last_socioeconomic?: any;
        last_health?: any;
        last_growth?: any;
        medical_profile?: any;
        vaccines?: any[];
        vaccine_summary?: any;
        milestones?: any[];
        idii_summary?: any;
        license?: any;
    }> {
        const { data } = await api.get(`/api/children/${id}`);
        return data;
    },

    /** Autocomplete: filtra por nombre/letras mientras se escribe. Requiere >=1 letra. */
    async search(q: string, limit = 10, tenantId?: number): Promise<Array<{ id: number; full_name: string; first_name: string; last_name: string; cedula: string | null; birth_date: string | null; age_display?: string; gender?: string; center_name?: string; tenant_id?: number; family_id?: number; representative?: { full_name: string; relationship: string; phone?: string } | null }>> {
        const params = new URLSearchParams({ q, limit: String(limit) });
        if (tenantId) params.append('tenant_id', String(tenantId));
        const { data } = await api.get<{ results: Array<{ id: number; full_name: string; first_name: string; last_name: string; cedula: string | null; birth_date: string | null; age_display?: string; gender?: string; center_name?: string; tenant_id?: number; family_id?: number; representative?: { full_name: string; relationship: string; phone?: string } | null }> }>(`/api/children/search?${params.toString()}`);
        return data.results;
    },

    async create(childData: any): Promise<Child> {
        const { data } = await api.post<{ message: string; child: Child }>('/api/children', childData);
        return data.child;
    },

    async update(id: number, childData: any): Promise<Child> {
        const { data } = await api.put<{ message: string; child: Child }>(`/api/children/${id}`, childData);
        return data.child;
    },

    // Representatives (Legacy/Specific usage)
    async getRepresentatives(childId: number): Promise<any[]> {
        const { data } = await api.get<{ representatives: any[] }>(`/api/children/${childId}/representatives`);
        return data.representatives;
    },

    async addRepresentative(childId: number, representative: any): Promise<any> {
        const { data } = await api.post<{ message: string; representative: any }>(`/api/children/${childId}/representatives`, representative);
        return data.representative;
    },

    async updateRepresentative(repId: number, representative: any): Promise<any> {
        const { data } = await api.put<{ message: string; representative: any }>(`/api/children/representatives/${repId}`, representative);
        return data.representative;
    },

    async deleteRepresentative(repId: number): Promise<void> {
        await api.delete(`/api/children/representatives/${repId}`);
    },

    async delete(id: number): Promise<void> {
        await api.delete(`/api/children/${id}`);
    },
};
