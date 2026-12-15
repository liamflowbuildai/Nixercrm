"use client";

import { useDraggable } from "@dnd-kit/core";
import type { MaintenancePayment, Project, SalesMonth } from "@/lib/types";
import { ProjectCard } from "./ProjectCard";

export function DraggableProjectCard({
  project,
  months,
  payments,
}: {
  project: Project;
  months: SalesMonth[];
  payments: MaintenancePayment[];
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: project.id,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={isDragging ? "opacity-40" : ""}
    >
      <ProjectCard project={project} months={months} payments={payments} />
    </div>
  );
}
