terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  backend "s3" {
    bucket = "tpt-smartcity-terraform-state"
    key    = "terraform/state"
    region = "ap-southeast-2"
  }
}

provider "aws" {
  region = "ap-southeast-2"
}

# VPC Configuration
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.0.0"

  name = "smartcity-vpc"
  cidr = "10.0.0.0/16"

  azs             = ["ap-southeast-2a", "ap-southeast-2b", "ap-southeast-2c"]
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]

  enable_nat_gateway = true
  single_nat_gateway = true

  tags = {
    Environment = "production"
    Project     = "TPT SmartCity"
  }
}

# EKS Cluster
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "19.15.3"

  cluster_name    = "smartcity-cluster"
  cluster_version = "1.28"

  vpc_id                         = module.vpc.vpc_id
  subnet_ids                     = module.vpc.private_subnets
  cluster_endpoint_public_access = true

  eks_managed_node_groups = {
    general = {
      instance_types = ["t3.large"]
      min_size       = 3
      max_size       = 6
      desired_size   = 3

      disk_size      = 50

      tags = {
        Environment = "production"
        Project     = "TPT SmartCity"
      }
    }
  }

  tags = {
    Environment = "production"
    Project     = "TPT SmartCity"
  }
}

# RDS PostgreSQL
module "rds" {
  source  = "terraform-aws-modules/rds/aws"
  version = "6.0.0"

  identifier = "smartcity-db"

  engine            = "postgres"
  engine_version    = "15"
  instance_class    = "db.t3.large"
  allocated_storage = 100

  name     = "smartcity"
  username = "admin"

  vpc_security_group_ids = [module.vpc.default_security_group_id]
  subnet_ids             = module.vpc.private_subnets

  publicly_accessible = false

  tags = {
    Environment = "production"
    Project     = "TPT SmartCity"
  }
}

# Redis Cache
module "redis" {
  source  = "terraform-aws-modules/elasticache/aws"
  version = "4.0.0"

  cluster_id           = "smartcity-cache"
  engine               = "redis"
  node_type            = "cache.t3.medium"
  num_cache_nodes      = 1
  parameter_group_name = "default.redis7"
  engine_version       = "7.0"
  port                 = 6379

  subnet_ids         = module.vpc.private_subnets
  security_group_ids = [module.vpc.default_security_group_id]

  tags = {
    Environment = "production"
    Project     = "TPT SmartCity"
  }
}

# ALB Load Balancer
module "alb" {
  source  = "terraform-aws-modules/alb/aws"
  version = "9.0.0"

  name               = "smartcity-alb"
  load_balancer_type = "application"
  vpc_id             = module.vpc.vpc_id
  subnets            = module.vpc.public_subnets

  security_group_ids = [module.vpc.default_security_group_id]

  target_groups = [
    {
      name             = "frontend"
      backend_protocol = "HTTP"
      backend_port     = 80
      target_type      = "ip"

      health_check = {
        enabled             = true
        path                = "/"
        matcher             = "200"
        interval            = 30
        timeout             = 5
        healthy_threshold   = 3
        unhealthy_threshold = 3
      }
    }
  ]

  tags = {
    Environment = "production"
    Project     = "TPT SmartCity"
  }
}

# CloudWatch Logging
resource "aws_cloudwatch_log_group" "smartcity" {
  name              = "/aws/eks/smartcity/application"
  retention_in_days = 30

  tags = {
    Environment = "production"
    Project     = "TPT SmartCity"
  }
}

output "eks_cluster_endpoint" {
  description = "EKS Cluster Endpoint"
  value       = module.eks.cluster_endpoint
}

output "alb_dns_name" {
  description = "Application Load Balancer DNS Name"
  value       = module.alb.lb_dns_name
}

output "db_endpoint" {
  description = "Database Endpoint"
  value       = module.rds.db_instance_address
  sensitive   = true
}

output "redis_endpoint" {
  description = "Redis Endpoint"
  value       = module.redis.cache_cluster_address
}