-- Матеріалом може бути й PDF; межа 30 МБ, як у додатку: скановані книжки рідко вміщаються в 10
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], file_size_limit = 31457280 where id = 'scans';
