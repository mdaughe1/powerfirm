-- Power Firm client apps (Books, Tax, Time, Sign, Manage, CRM, Sales): everything in schema [apps]. Safe to run more than once.
-- Every row carries the client's portal account code (Account) and the app (Kind); the app only ever reads one client's rows.
IF SCHEMA_ID(N'apps') IS NULL EXEC(N'CREATE SCHEMA apps');
GO
IF OBJECT_ID(N'apps.Record') IS NULL CREATE TABLE apps.Record (
  RecordId BIGINT IDENTITY PRIMARY KEY,
  Kind VARCHAR(20) NOT NULL,
  Account NVARCHAR(40) NOT NULL,
  Entity VARCHAR(40) NOT NULL,
  Data NVARCHAR(MAX) NOT NULL,
  Sys NVARCHAR(MAX) NULL,
  CreatedBy NVARCHAR(254) NOT NULL,
  CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Record_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedBy NVARCHAR(254) NOT NULL,
  UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Record_UpdatedAt DEFAULT SYSUTCDATETIME(),
  Deleted BIT NOT NULL CONSTRAINT DF_Record_Deleted DEFAULT 0
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Record_Scope' AND object_id = OBJECT_ID(N'apps.Record'))
  CREATE INDEX IX_Record_Scope ON apps.Record (Kind, Account, Entity, Deleted) INCLUDE (UpdatedAt);
GO
IF OBJECT_ID(N'apps.History') IS NULL CREATE TABLE apps.History (
  HistoryId BIGINT IDENTITY PRIMARY KEY,
  RecordId BIGINT NOT NULL,
  Kind VARCHAR(20) NOT NULL,
  Account NVARCHAR(40) NOT NULL,
  Who NVARCHAR(254) NOT NULL,
  Action NVARCHAR(40) NOT NULL,
  Detail NVARCHAR(MAX) NULL,
  At DATETIME2 NOT NULL CONSTRAINT DF_History_At DEFAULT SYSUTCDATETIME()
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_History_Record' AND object_id = OBJECT_ID(N'apps.History'))
  CREATE INDEX IX_History_Record ON apps.History (RecordId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_History_Scope' AND object_id = OBJECT_ID(N'apps.History'))
  CREATE INDEX IX_History_Scope ON apps.History (Kind, Account, HistoryId);
GO
IF OBJECT_ID(N'apps.SignFile') IS NULL CREATE TABLE apps.SignFile (
  RecordId BIGINT PRIMARY KEY,
  Account NVARCHAR(40) NOT NULL,
  FileName NVARCHAR(200) NOT NULL,
  Bytes VARBINARY(MAX) NOT NULL,
  Sha256 CHAR(64) NOT NULL,
  Size INT NOT NULL,
  UploadedBy NVARCHAR(254) NOT NULL,
  UploadedAt DATETIME2 NOT NULL CONSTRAINT DF_SignFile_At DEFAULT SYSUTCDATETIME()
);
GO
IF OBJECT_ID(N'apps.SignToken') IS NULL CREATE TABLE apps.SignToken (
  TokenHash CHAR(64) PRIMARY KEY,
  RecordId BIGINT NOT NULL,
  Account NVARCHAR(40) NOT NULL,
  AccountName NVARCHAR(200) NOT NULL CONSTRAINT DF_SignToken_Name DEFAULT N'',
  ExpiresAt DATETIME2 NOT NULL,
  UsedAt DATETIME2 NULL,
  Revoked BIT NOT NULL CONSTRAINT DF_SignToken_Revoked DEFAULT 0,
  CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_SignToken_At DEFAULT SYSUTCDATETIME()
);
GO
-- Files attached to records (all seven apps). The file itself is in Azure Blob Storage (BlobName) or, when no storage
-- account is set up, in Bytes. Size is what's billed as file storage.
IF OBJECT_ID(N'apps.Attachment') IS NULL CREATE TABLE apps.Attachment (
  FileId BIGINT IDENTITY PRIMARY KEY,
  RecordId BIGINT NOT NULL,
  Kind VARCHAR(20) NOT NULL,
  Account NVARCHAR(40) NOT NULL,
  FileName NVARCHAR(200) NOT NULL,
  ContentType VARCHAR(100) NOT NULL,
  Size BIGINT NOT NULL,
  Sha256 CHAR(64) NOT NULL,
  BlobName NVARCHAR(400) NULL,
  Bytes VARBINARY(MAX) NULL,
  UploadedBy NVARCHAR(254) NOT NULL,
  UploadedAt DATETIME2 NOT NULL CONSTRAINT DF_Attachment_At DEFAULT SYSUTCDATETIME(),
  Deleted BIT NOT NULL CONSTRAINT DF_Attachment_Deleted DEFAULT 0,
  DeletedAt DATETIME2 NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Attachment_Record' AND object_id = OBJECT_ID(N'apps.Attachment'))
  CREATE INDEX IX_Attachment_Record ON apps.Attachment (Kind, Account, RecordId, Deleted);
GO
-- Every AI request's tokens, kept for billing: each row is reported to the portal (Reported = 1 once it was accepted).
IF OBJECT_ID(N'apps.AiUsage') IS NULL CREATE TABLE apps.AiUsage (
  AiUsageId BIGINT IDENTITY PRIMARY KEY,
  Ref NVARCHAR(150) NOT NULL,
  Kind VARCHAR(20) NOT NULL,
  Account NVARCHAR(40) NOT NULL,
  Who NVARCHAR(254) NOT NULL,
  Model VARCHAR(80) NOT NULL,
  InputTokens INT NOT NULL,
  OutputTokens INT NOT NULL,
  CacheWriteTokens INT NOT NULL CONSTRAINT DF_AiUsage_CW DEFAULT 0,
  CacheReadTokens INT NOT NULL CONSTRAINT DF_AiUsage_CR DEFAULT 0,
  Day DATE NOT NULL,
  Reported BIT NOT NULL CONSTRAINT DF_AiUsage_Reported DEFAULT 0,
  ReportError NVARCHAR(400) NULL,
  At DATETIME2 NOT NULL CONSTRAINT DF_AiUsage_At DEFAULT SYSUTCDATETIME(),
  CONSTRAINT UQ_AiUsage_Ref UNIQUE (Ref)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AiUsage_Reported' AND object_id = OBJECT_ID(N'apps.AiUsage'))
  CREATE INDEX IX_AiUsage_Reported ON apps.AiUsage (Reported) INCLUDE (Kind, Account);
GO
