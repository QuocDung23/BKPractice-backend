// These expressions use the alias p for the source Problem in both batch and runtime queries.
export const publishedProblem = "p.publish_status = 'PUBLISHED' AND p.deleted_at IS NULL";
export const embeddingSourceHash = `
  encode(sha256(convert_to(
    jsonb_build_array(p.title, p.description, p.input_specification, p.output_specification)::text,
    'UTF8'
  )), 'hex')
`;
