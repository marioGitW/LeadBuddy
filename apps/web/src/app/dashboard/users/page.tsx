import type { Metadata } from "next";
import { listUsers } from "@leadbuddy/db";
import { DeleteButton } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireOwner } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/roles";
import { UserDialog } from "./user-dialog";

export const metadata: Metadata = { title: "Корисници | LeadBuddy" };

export default async function UsersPage() {
  const owner = await requireOwner();
  const users = await listUsers(owner.businessId, getDb());

  return (
    <div className="grid gap-6">
      <PageHeader title="Корисници" description="Луѓето што работат во вашиот бизнис.">
        <UserDialog />
      </PageHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Име</TableHead>
            <TableHead>Е-пошта</TableHead>
            <TableHead>Улога</TableHead>
            <TableHead>
              <span className="sr-only">Акции</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => {
            const isSelf = user.id === owner.id;
            return (
              <TableRow key={user.id}>
                <TableCell className="font-medium">
                  {user.name}
                  {isSelf ? <span className="text-muted-foreground"> (вие)</span> : null}
                </TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>
                  <Badge variant={user.role === "owner" ? "default" : "secondary"}>
                    {ROLE_LABELS[user.role]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <UserDialog user={user} isSelf={isSelf} />
                    {isSelf ? null : (
                      <DeleteButton url={`/api/users/${user.id}`} name={user.name} />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
