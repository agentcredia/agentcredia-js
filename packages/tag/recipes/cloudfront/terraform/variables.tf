variable "proxy_key_secret_arn" {
  description = "The ARN of the Secrets Manager secret, in us-east-1, whose text is your proxy key."
  type        = string

  validation {
    condition     = can(regex("^arn:[a-z-]+:secretsmanager:us-east-1:[0-9]{12}:secret:.+$", var.proxy_key_secret_arn))
    error_message = "Give the ARN of a Secrets Manager secret in us-east-1."
  }
}

variable "name_prefix" {
  description = "The start of each resource's name."
  type        = string
  default     = "agentcredia-forwarder"
}
