CREATE TABLE IF NOT EXISTS `user_consents` (
	`user_id` text PRIMARY KEY NOT NULL,
	`guardian_name` text,
	`guardian_email` text,
	`guardian_at` integer,
	`groups_at` integer,
	`offers_status` text DEFAULT 'nao' NOT NULL,
	`offers_email` text,
	`offers_at` integer,
	`policy` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
