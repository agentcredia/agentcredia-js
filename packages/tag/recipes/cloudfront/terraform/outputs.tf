# What your distribution's two origins and two ordered cache behaviours take.

output "files_origin_domain" {
  description = "The origin of the behaviour <path>/tag/* (HTTPS only, no custom header)."
  value       = "cdn.agentcredia.com"
}

output "files_function_arn" {
  description = "Associate with <path>/tag/* on the viewer request."
  value       = aws_cloudfront_function.files.arn
}

output "files_cache_policy_id" {
  description = "The managed policy CachingOptimized, for <path>/tag/*. No origin request policy on that behaviour."
  value       = "658327ea-f89d-4fab-a63d-7e88639e58f6"
}

output "files_response_headers_policy_id" {
  description = "The response headers policy of <path>/tag/*."
  value       = aws_cloudfront_response_headers_policy.files.id
}

output "sends_origin_domain" {
  description = "The origin of the behaviour <path>/v1/* (HTTPS only). The function answers itself, so this origin is never called; it carries the custom header below."
  value       = "ingest.agentcredia.com"
}

output "sends_origin_custom_header" {
  description = "The custom header of that origin: the secret's ARN, never the key."
  value = {
    name  = "x-agentcredia-proxy-key-secret"
    value = var.proxy_key_secret_arn
  }
}

output "sends_function_version_arn" {
  description = "Associate with <path>/v1/* on the origin request, with the body included."
  value       = aws_lambda_function.sends.qualified_arn
}

output "sends_cache_policy_id" {
  description = "The managed policy CachingDisabled, for <path>/v1/*. Allow every method on that behaviour."
  value       = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
}

output "sends_origin_request_policy_id" {
  description = "The origin request policy of <path>/v1/*."
  value       = aws_cloudfront_origin_request_policy.sends.id
}
