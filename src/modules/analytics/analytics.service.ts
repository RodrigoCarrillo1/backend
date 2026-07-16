import { endOfLocalToday, formatLocalIsoDate } from "../../lib/date-only.js";
import { prisma } from "../../lib/prisma.js";
import type { MaintenanceAnalyticsQuery } from "./analytics.schemas.js";

const SERVICE_TYPE_LABELS: Record<string, string> = {
  OIL_CHANGE: "Cambio de aceite",
  FILTERS: "Filtros",
  BRAKES: "Frenos",
  TIRES: "Llantas",
  ALIGNMENT: "Alineación y balanceo",
  GENERAL_INSPECTION: "Revisión general",
  OTHER: "Otro",
};

const VALID_SERVICE_TYPES = new Set(Object.keys(SERVICE_TYPE_LABELS));

type ServiceRow = {
  id: string;
  vehicleId: string;
  serviceType: string;
  customTypeLabel: string | null;
  performedAt: Date;
  mileageAtService: number;
  cost: { toNumber?: () => number } | number | null;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    licensePlate: string;
  };
};

function monthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function formatMonthLabel(month: string): string {
  const [year, monthNum] = month.split("-");
  const date = new Date(Number(year), Number(monthNum) - 1, 1);
  return date.toLocaleDateString("es-MX", { month: "short", year: "numeric" });
}

function subtractMonths(months: number): string {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - (months - 1));
  return formatLocalIsoDate(date);
}

function buildPeriodLabel(query: MaintenanceAnalyticsQuery): string {
  if (query.from && query.to) {
    const fromDate = new Date(`${query.from}T12:00:00`).toLocaleDateString("es-MX", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const toDate = new Date(`${query.to}T12:00:00`).toLocaleDateString("es-MX", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return `${fromDate} – ${toDate}`;
  }
  if (query.from) {
    return `Desde ${new Date(`${query.from}T12:00:00`).toLocaleDateString("es-MX", { month: "short", year: "numeric" })}`;
  }
  if (query.to) {
    return `Hasta ${new Date(`${query.to}T12:00:00`).toLocaleDateString("es-MX", { month: "short", year: "numeric" })}`;
  }
  return `Últimos ${query.months} meses`;
}

function serviceCost(cost: ServiceRow["cost"]): number {
  if (cost === null) return 0;
  if (typeof cost === "number") return cost;
  if (typeof cost.toNumber === "function") return cost.toNumber();
  return Number(cost);
}

function serviceTypeLabel(service: Pick<ServiceRow, "serviceType" | "customTypeLabel">) {
  if (service.serviceType === "OTHER" && service.customTypeLabel) {
    return service.customTypeLabel;
  }
  return SERVICE_TYPE_LABELS[service.serviceType] ?? service.serviceType;
}

function vehicleLabel(vehicle: ServiceRow["vehicle"]) {
  return `${vehicle.brand} ${vehicle.model} · ${vehicle.licensePlate}`;
}

function buildDateFilter(query: MaintenanceAnalyticsQuery) {
  const completedBefore = endOfLocalToday();

  if (query.from || query.to) {
    return {
      performedAt: {
        lte: completedBefore,
        ...(query.from ? { gte: new Date(`${query.from}T12:00:00`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999`) } : {}),
      },
    };
  }

  const fromIso = subtractMonths(query.months);
  return {
    performedAt: {
      gte: new Date(`${fromIso}T12:00:00`),
      lte: completedBefore,
    },
  };
}

export async function getMaintenanceAnalytics(
  userId: string,
  query: MaintenanceAnalyticsQuery,
) {
  const serviceTypes = query.serviceTypes?.filter((type) => VALID_SERVICE_TYPES.has(type));

  const services = await prisma.maintenanceService.findMany({
    where: {
      vehicle: { userId },
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...buildDateFilter(query),
      ...(serviceTypes && serviceTypes.length > 0
        ? { serviceType: { in: serviceTypes as never[] } }
        : {}),
    },
    select: {
      id: true,
      vehicleId: true,
      serviceType: true,
      customTypeLabel: true,
      performedAt: true,
      mileageAtService: true,
      cost: true,
      vehicle: {
        select: {
          id: true,
          brand: true,
          model: true,
          licensePlate: true,
        },
      },
    },
    orderBy: { performedAt: "asc" },
  });

  const rows = services as ServiceRow[];

  let totalCost = 0;
  let servicesWithCost = 0;

  const monthCostMap = new Map<string, { total: number; count: number }>();
  const monthCountMap = new Map<string, number>();
  const typeMap = new Map<
    string,
    { serviceType: string; label: string; total: number; count: number }
  >();
  const vehicleMap = new Map<
    string,
    { vehicleId: string; label: string; total: number; count: number }
  >();
  const mileageSeries: { date: string; mileage: number }[] = [];

  for (const service of rows) {
    const month = monthKey(service.performedAt);
    const cost = serviceCost(service.cost);
    const dateIso = formatLocalIsoDate(service.performedAt);

    monthCountMap.set(month, (monthCountMap.get(month) ?? 0) + 1);

    if (cost > 0) {
      totalCost += cost;
      servicesWithCost += 1;

      const monthCost = monthCostMap.get(month) ?? { total: 0, count: 0 };
      monthCost.total += cost;
      monthCost.count += 1;
      monthCostMap.set(month, monthCost);
    }

    const typeKey = service.serviceType;
    const typeEntry = typeMap.get(typeKey) ?? {
      serviceType: typeKey,
      label: serviceTypeLabel(service),
      total: 0,
      count: 0,
    };
    typeEntry.count += 1;
    if (cost > 0) {
      typeEntry.total += cost;
    }
    typeMap.set(typeKey, typeEntry);

    const vehicleEntry = vehicleMap.get(service.vehicleId) ?? {
      vehicleId: service.vehicleId,
      label: vehicleLabel(service.vehicle),
      total: 0,
      count: 0,
    };
    vehicleEntry.count += 1;
    if (cost > 0) {
      vehicleEntry.total += cost;
    }
    vehicleMap.set(service.vehicleId, vehicleEntry);

    mileageSeries.push({
      date: dateIso,
      mileage: service.mileageAtService,
    });
  }

  const allMonths = new Set([...monthCostMap.keys(), ...monthCountMap.keys()]);
  const sortedMonths = [...allMonths].sort();

  return {
    overview: {
      totalCost,
      serviceCount: rows.length,
      avgCostPerService:
        servicesWithCost > 0 ? Math.round((totalCost / servicesWithCost) * 100) / 100 : null,
      periodLabel: buildPeriodLabel(query),
    },
    costByMonth: sortedMonths.map((month) => ({
      month,
      label: formatMonthLabel(month),
      total: monthCostMap.get(month)?.total ?? 0,
      count: monthCostMap.get(month)?.count ?? 0,
    })),
    costByServiceType: [...typeMap.values()]
      .filter((entry) => entry.total > 0)
      .sort((a, b) => b.total - a.total),
    costByVehicle: [...vehicleMap.values()]
      .filter((entry) => entry.total > 0)
      .sort((a, b) => b.total - a.total),
    servicesByMonth: sortedMonths.map((month) => ({
      month,
      label: formatMonthLabel(month),
      count: monthCountMap.get(month) ?? 0,
    })),
    mileageSeries,
  };
}
