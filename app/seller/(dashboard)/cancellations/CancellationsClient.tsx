'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export default function CancellationsClient({ cancellations }: { cancellations: any[] }) {
  return (
    <div className="rounded-md border bg-card overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Order ID</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Note</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {cancellations.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-center h-32 text-muted-foreground">
                No cancellation requests.
              </TableCell>
            </TableRow>
          ) : (
            cancellations.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-mono text-xs font-bold">
                  {item.orders?.order_group_id?.split('-')[0] || item.orders?.id?.split('-')[0]}
                </TableCell>
                <TableCell>{new Date(item.created_at).toLocaleDateString()}</TableCell>
                <TableCell>{item.profiles?.name}</TableCell>
                <TableCell className="font-medium text-xs">{item.reason}</TableCell>
                <TableCell className="max-w-[150px] truncate text-xs" title={item.note}>{item.note || '-'}</TableCell>
                <TableCell>
                  <span className="capitalize">{item.status}</span>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}
