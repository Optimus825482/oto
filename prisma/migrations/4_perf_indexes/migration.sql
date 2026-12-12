-- CreateIndex
CREATE INDEX "NotificationLog_createdAt_idx" ON "NotificationLog"("createdAt");

-- CreateIndex
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");

-- CreateIndex
CREATE INDEX "Order_supplierId_createdAt_idx" ON "Order"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "SupplierOffer_supplierId_createdAt_idx" ON "SupplierOffer"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "TestLabRecord_result_idx" ON "TestLabRecord"("result");

