-- Mensaje del ticket por WhatsApp en Datos de la empresa. Columna opcional:
-- las empresas existentes quedan en NULL y usan el mensaje predeterminado.
ALTER TABLE `company_profiles` ADD COLUMN `whatsappTicketMessage` TEXT NULL;
