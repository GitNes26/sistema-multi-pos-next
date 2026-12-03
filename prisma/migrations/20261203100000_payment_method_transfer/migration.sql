-- Método de pago «Transferencia». Solo agrega un valor al final del ENUM: los registros
-- existentes conservan su método y nada cambia de valor.
ALTER TABLE `orders` MODIFY `paymentMethod` ENUM('cash', 'card', 'wallet', 'other', 'points', 'credit', 'transfer') NULL;
ALTER TABLE `sale_payments` MODIFY `method` ENUM('cash', 'card', 'wallet', 'other', 'points', 'credit', 'transfer') NOT NULL;
ALTER TABLE `sale_return_payments` MODIFY `method` ENUM('cash', 'card', 'wallet', 'other', 'points', 'credit', 'transfer') NOT NULL;
