-- The subtopics of OCR J277, so a topic in the curriculum library opens to show
-- what the specification covers. NOT APPLIED to production.
-- Short labels in our own words. Points an administrator has already filled in
-- are left alone. Safe to run again.
update qbank.spec_refs r set elements = v.elements
  from (values
  ('j277-p1', '1.1.1', array['What the CPU does: the fetch-execute cycle', 'CPU parts: ALU, CU, cache, registers', 'Von Neumann architecture', 'Registers: MAR, MDR, program counter, accumulator']),
  ('j277-p1', '1.1.2', array['Clock speed', 'Cache size', 'Number of cores']),
  ('j277-p1', '1.1.3', array['What an embedded system is for', 'Features of embedded systems', 'Examples of embedded systems']),
  ('j277-p1', '1.2.1', array['Why computers need primary storage', 'RAM and ROM: differences and purposes', 'Virtual memory']),
  ('j277-p1', '1.2.2', array['Why computers need secondary storage', 'Optical, magnetic and solid state storage', 'Choosing storage: capacity, speed, portability, durability, reliability, cost']),
  ('j277-p1', '1.2.3', array['Bit, nibble, byte, kilobyte, megabyte, gigabyte, terabyte, petabyte', 'Why data is stored in binary', 'Calculating storage capacity and file sizes']),
  ('j277-p1', '1.2.4', array['Numbers: denary, binary (up to 8 bits) and hexadecimal conversion', 'Adding binary numbers and overflow', 'Binary shifts', 'Characters: character sets, ASCII and Unicode', 'Images: pixels, colour depth, resolution and metadata', 'Sound: sample rate, bit depth, duration and playback quality']),
  ('j277-p1', '1.2.5', array['Why compression is needed', 'Lossy compression', 'Lossless compression']),
  ('j277-p1', '1.3.1', array['LANs and WANs', 'What affects network performance', 'Client-server and peer-to-peer networks', 'Hardware: wireless access points, routers, switches, NICs, transmission media', 'The Internet: DNS, hosting, the cloud, web servers and clients', 'Star and mesh topologies']),
  ('j277-p1', '1.3.2', array['Wired (Ethernet) and wireless (Wi-Fi, Bluetooth) connections', 'Encryption', 'IP addressing and MAC addressing', 'Standards', 'Protocols: TCP/IP, HTTP, HTTPS, FTP, POP, IMAP, SMTP', 'Layers and why they are used']),
  ('j277-p1', '1.4.1', array['Malware', 'Social engineering, such as phishing', 'Brute-force attacks', 'Denial of service attacks', 'Data interception and theft', 'SQL injection']),
  ('j277-p1', '1.4.2', array['Penetration testing', 'Anti-malware software', 'Firewalls', 'User access levels', 'Passwords', 'Encryption', 'Physical security']),
  ('j277-p1', '1.5.1', array['User interface', 'Memory management and multitasking', 'Peripheral management and drivers', 'User management', 'File management']),
  ('j277-p1', '1.5.2', array['What utility software is for', 'Encryption software', 'Defragmentation', 'Data compression']),
  ('j277-p1', '1.6.1', array['Ethical, legal, cultural, environmental and privacy issues', 'Data Protection Act 2018', 'Computer Misuse Act 1990', 'Copyright, Designs and Patents Act 1988', 'Software licences: open source and proprietary']),
  ('j277-p2', '2.1.1', array['Abstraction', 'Decomposition', 'Algorithmic thinking']),
  ('j277-p2', '2.1.2', array['Inputs, processes and outputs', 'Structure diagrams', 'Creating, completing and refining algorithms: pseudocode, flowcharts, reference language', 'Common errors', 'Trace tables']),
  ('j277-p2', '2.1.3', array['Binary search', 'Linear search', 'Bubble sort', 'Merge sort', 'Insertion sort']),
  ('j277-p2', '2.2.1', array['Variables, constants, operators, inputs, outputs and assignments', 'Sequence, selection and iteration (count and condition controlled)', 'Arithmetic operators, including MOD, DIV and exponentiation', 'Comparison operators', 'Boolean operators AND, OR and NOT']),
  ('j277-p2', '2.2.2', array['Integer', 'Real', 'Boolean', 'Character and string', 'Casting']),
  ('j277-p2', '2.2.3', array['String manipulation', 'File handling: open, read, write, close', 'Records', 'SQL: SELECT, FROM, WHERE', 'One- and two-dimensional arrays', 'Sub programs: functions and procedures', 'Random number generation']),
  ('j277-p2', '2.3.1', array['Anticipating misuse', 'Authentication', 'Input validation', 'Maintainability: sub programs, naming, indentation, comments']),
  ('j277-p2', '2.3.2', array['Why programs are tested', 'Iterative and final (terminal) testing', 'Syntax errors and logic errors', 'Test data: normal, boundary, invalid and erroneous', 'Refining algorithms']),
  ('j277-p2', '2.4.1', array['Logic diagrams for AND, OR and NOT', 'Truth tables', 'Combining AND, OR and NOT', 'Applying logic to solve problems']),
  ('j277-p2', '2.5.1', array['High-level and low-level languages', 'Why translators are needed', 'Compilers and interpreters']),
  ('j277-p2', '2.5.2', array['Editors', 'Error diagnostics', 'Run-time environment', 'Translators'])
  ) v(unit_id, code, elements)
 where r.unit_id = v.unit_id and r.code = v.code and cardinality(r.elements) = 0;

-- As before, with each point's subtopics in the list.
create or replace function public.curriculum(unit text default null, spec text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t lessons.topic_pages; staff boolean := auth.uid() is not null and public.is_teacher();
begin
  if unit is null then
    return jsonb_build_object(
      'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'stage', case when c.id = 'ks3' then 'Key Stage 3' else 'Key Stage 4' end,
            'title', case when c.id = 'ks3' then 'KS3 Computing' else y.code || ' ' || y.title end, 'unit', c.unit_label) order by y.position, c.position), '[]')
          from qbank.courses c join qbank.qualifications y on y.id = c.qualification_id where exists (select 1 from qbank.units u where u.course_id = c.id)),
      'units', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'course', u.course_id, 'code', u.code, 'title', u.title) order by u.position), '[]') from qbank.units u),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'unit', o.unit_id, 'code', o.code, 'title', o.title) order by o.unit_id, o.position), '[]') from qbank.topics o),
      'points', (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'topic', r.topic_id, 'code', r.code, 'title', r.title, 'elements', r.elements,
            'page', exists (select 1 from lessons.topic_pages g where g.unit_id = r.unit_id and g.spec_ref = r.code and g.status = 'published'),
            'questions', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published' and q.visibility = 'practice'),
            'lessons', case when staff then (select count(*) from lessons.lessons l where l.unit_id = r.unit_id and r.code = any (l.spec_refs) and l.archived_at is null and l.kind = 'lesson'
                                               and (l.owner_id = auth.uid() or (l.owner_id is null and l.status = 'published'))) else 0 end)
            order by r.unit_id, r.position), '[]') from qbank.spec_refs r));
  end if;
  select * into t from lessons.topic_pages g where g.unit_id = curriculum.unit and g.spec_ref = curriculum.spec and (g.status = 'published' or staff);
  return (select jsonb_build_object('unit', r.unit_id, 'code', r.code, 'title', r.title, 'topic', r.topic_id, 'course', u.course_id, 'elements', r.elements,
      'body', case when t.unit_id is not null then t.body end, 'status', t.status,
      'practice', (select coalesce(jsonb_agg(q.id order by q.position, q.id), '[]') from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code
                     and lessons.usable(q) and q.scenario_id is null))
    || case when staff then jsonb_build_object('guidance', coalesce(t.guidance, '{}'),
      'lessons', (select coalesce(jsonb_agg(lessons.lesson_json(l) order by l.owner_id nulls first, l.title), '[]') from lessons.lessons l where l.unit_id = r.unit_id and r.code = any (l.spec_refs) and l.archived_at is null
                    and (l.owner_id = auth.uid() or (l.owner_id is null and l.status = 'published'))),
      'families', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'misconception', f.misconception) order by f.id), '[]') from qbank.families f where f.unit_id = r.unit_id and f.spec_ref = r.code)) else '{}' end
    from qbank.spec_refs r join qbank.units u on u.id = r.unit_id where r.unit_id = curriculum.unit and r.code = curriculum.spec);
end $$;
revoke all on function public.curriculum(text, text) from public;
grant execute on function public.curriculum(text, text) to anon, authenticated;
